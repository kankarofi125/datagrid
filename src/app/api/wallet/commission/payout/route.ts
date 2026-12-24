import { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth/session";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import {
  MAX_TRANSFER_NGN,
  parseStrictAmount,
  toKoboSafe,
} from "@/lib/money";
import {
  creditWalletInTx,
  debitWalletInTx,
  getWalletBalance,
  runWalletTransaction,
  WalletError,
} from "@/lib/wallet/service";
import { makeIdempotencyKey, makeOrderRef } from "@/lib/order-ref";

/** Atomically move commission wallet → main wallet */
export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const pin = String(body.pin || "");
  const rawIdem =
    typeof body.idempotencyKey === "string"
      ? body.idempotencyKey.trim().slice(0, 80)
      : "";

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !user.isActive) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const pinCheck = await verifyTransactionPinWithLockout(
    user.id,
    pin,
    user.pinHash
  );
  if (!pinCheck.ok) {
    return privateJson(
      {
        error: pinCheck.error,
        code: pinCheck.code,
        attemptsLeft: pinCheck.attemptsLeft,
        retryAfterSec: pinCheck.retryAfterSec,
      },
      { status: pinCheck.status }
    );
  }

  // First of all: once the money has moved there is nothing left to pay out.
  const idem = rawIdem
    ? `${user.id}:cmp:${rawIdem}`
    : `${user.id}:${makeIdempotencyKey("cmp")}`;

  const existing = await prisma.transaction.findFirst({
    where: { idempotencyKey: idem, userId: user.id },
  });
  if (existing) {
    if (existing.status === "DELIVERED") {
      const balance = await getWalletBalance(user.id, "MAIN");
      return privateJson({
        ok: true,
        replayed: true,
        orderRef: existing.orderRef,
        amount: Number(existing.amount),
        balance,
      });
    }
    return privateJson(
      { error: "This payout did not go through. Start a new one.", code: "IDEMPOTENCY_FAILED" },
      { status: 409 }
    );
  }

  const commission = await prisma.wallet.findUnique({
    where: { userId_kind: { userId: user.id, kind: "COMMISSION" } },
  });
  const available = toKoboSafe(Number(commission?.balance ?? 0));

  const wantsAll =
    body.all === true ||
    body.amount === undefined ||
    body.amount === null ||
    body.amount === "";

  let amount: number;
  if (wantsAll) {
    amount = available;
  } else {
    const parsed = parseStrictAmount(body.amount, {
      min: 1,
      max: MAX_TRANSFER_NGN,
    });
    if (parsed === null) {
      return privateJson(
        { error: "Enter a valid payout amount (minimum ₦1)" },
        { status: 400 }
      );
    }
    amount = parsed;
  }

  if (!Number.isFinite(amount) || amount < 1 || amount > available) {
    return privateJson(
      { error: `Available commission: ₦${available.toLocaleString("en-NG")}` },
      { status: 400 }
    );
  }

  try {
    const orderRef = makeOrderRef();
    const now = new Date();

    const { mainBalance } = await runWalletTransaction(
      async (tx) => {
        const row = await tx.transaction.create({
          data: {
            userId: user.id,
            service: "COMMISSION_PAYOUT",
            status: "DELIVERED",
            amount,
            idempotencyKey: idem,
            orderRef,
            deliveredAt: now,
            statusTrail: JSON.stringify([
              {
                at: now.toISOString(),
                status: "DELIVERED",
                note: "Commission → main",
              },
            ]),
          },
        });

        await debitWalletInTx(tx, {
          userId: user.id,
          amount,
          kind: "COMMISSION",
          transactionId: row.id,
          memo: "Commission payout",
        });

        const bal = await creditWalletInTx(tx, {
          userId: user.id,
          amount,
          kind: "MAIN",
          transactionId: row.id,
          memo: "Commission payout",
        });

        return { mainBalance: bal };
      },
      [user.id]
    );

    return privateJson({
      ok: true,
      orderRef,
      amount,
      balance: mainBalance,
    });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      const replay = await prisma.transaction.findFirst({
        where: { idempotencyKey: idem, userId: user.id },
      });
      if (replay?.status === "DELIVERED") {
        const balance = await getWalletBalance(user.id, "MAIN");
        return privateJson({
          ok: true,
          replayed: true,
          orderRef: replay.orderRef,
          amount: Number(replay.amount),
          balance,
        });
      }
      return privateJson({ error: "Duplicate payout request" }, { status: 409 });
    }
    if (e instanceof WalletError) {
      return privateJson(
        { error: e.message },
        { status: e.code === "INSUFFICIENT" ? 402 : 400 }
      );
    }
    return privateJson({ error: "Payout failed" }, { status: 500 });
  }
}
