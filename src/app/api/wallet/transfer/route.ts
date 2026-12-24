import { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth/session";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { MAX_TRANSFER_NGN, parseStrictAmount } from "@/lib/money";
import {
  creditWalletInTx,
  debitWalletInTx,
  getWalletBalance,
  runWalletTransaction,
  WalletError,
} from "@/lib/wallet/service";
import { toLocalPhone, toE164 } from "@/lib/phone";
import { makeIdempotencyKey, makeOrderRef } from "@/lib/order-ref";
import { CacheTags, invalidate } from "@/lib/cache";
import { publishRealtime, userChannel } from "@/lib/realtime";

/** Atomic wallet → wallet transfer by phone */
export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const amount = parseStrictAmount(body.amount, {
    min: 50,
    max: MAX_TRANSFER_NGN,
  });
  const pin = String(body.pin || "");
  const local = toLocalPhone(String(body.phone || ""));
  const e164 = local ? toE164(local) : null;
  const rawIdem =
    typeof body.idempotencyKey === "string"
      ? body.idempotencyKey.trim().slice(0, 80)
      : "";

  if (!local || !e164) {
    return privateJson({ error: "Invalid recipient phone" }, { status: 400 });
  }
  if (amount === null) {
    return privateJson(
      {
        error: `Enter a valid transfer amount between ₦50 and ₦${MAX_TRANSFER_NGN.toLocaleString("en-NG")}`,
      },
      { status: 400 }
    );
  }

  const sender = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!sender || !sender.isActive) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const pinCheck = await verifyTransactionPinWithLockout(
    sender.id,
    pin,
    sender.pinHash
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

  const recipient = await prisma.user.findFirst({
    where: { OR: [{ phoneLocal: local }, { phone: e164 }] },
  });
  if (!recipient || !recipient.isActive) {
    return privateJson(
      { error: "Recipient has no active DataGrid account." },
      { status: 404 }
    );
  }
  if (recipient.id === sender.id) {
    return privateJson({ error: "Cannot transfer to yourself" }, { status: 400 });
  }

  const idem = rawIdem
    ? `${sender.id}:xfer:${rawIdem}`
    : `${sender.id}:${makeIdempotencyKey("xfer")}`;

  // User-scoped idempotency replay
  const existing = await prisma.transaction.findFirst({
    where: { idempotencyKey: idem, userId: sender.id },
  });
  if (existing) {
    if (existing.status === "DELIVERED") {
      const balance = await getWalletBalance(sender.id, "MAIN");
      return privateJson({
        ok: true,
        replayed: true,
        orderRef: existing.orderRef,
        balance,
        recipient: existing.phone || local,
        recipientName: recipient.name?.trim() || null,
      });
    }
    return privateJson(
      { error: "This transfer did not go through. Start a new one.", code: "IDEMPOTENCY_FAILED" },
      { status: 409 }
    );
  }

  const orderRef = makeOrderRef();
  const now = new Date();
  const recipientDisplayName = recipient.name?.trim() || null;
  const senderDisplayName = sender.name?.trim() || null;
  const toLabel = recipientDisplayName
    ? `${recipientDisplayName} (${local})`
    : local;
  const fromLabel = senderDisplayName
    ? `${senderDisplayName} (${sender.phoneLocal})`
    : sender.phoneLocal;

  try {
    const { balanceAfter } = await runWalletTransaction(
      async (tx) => {
        const txOut = await tx.transaction.create({
          data: {
            userId: sender.id,
            service: "WALLET_TRANSFER",
            status: "DELIVERED",
            amount,
            phone: local,
            idempotencyKey: idem,
            orderRef,
            deliveredAt: now,
            meta: JSON.stringify({
              toUserId: recipient.id,
              toName: recipientDisplayName,
              direction: "OUT",
            }),
            statusTrail: JSON.stringify([
              { at: now.toISOString(), status: "DELIVERED", note: `To ${toLabel}` },
            ]),
          },
        });

        const nextSenderBal = await debitWalletInTx(tx, {
          userId: sender.id,
          amount,
          transactionId: txOut.id,
          memo: `Transfer to ${toLabel}`,
        });

        await creditWalletInTx(tx, {
          userId: recipient.id,
          amount,
          transactionId: txOut.id,
          memo: `Transfer from ${fromLabel}`,
        });

        await tx.transaction.create({
          data: {
            userId: recipient.id,
            service: "WALLET_TRANSFER",
            status: "DELIVERED",
            amount,
            phone: sender.phoneLocal,
            idempotencyKey: `${idem}:in`,
            orderRef: makeOrderRef(),
            deliveredAt: now,
            meta: JSON.stringify({
              fromUserId: sender.id,
              fromName: senderDisplayName,
              direction: "IN",
              pair: orderRef,
            }),
            statusTrail: JSON.stringify([
              { at: now.toISOString(), status: "DELIVERED", note: `From ${fromLabel}` },
            ]),
          },
        });

        return { balanceAfter: nextSenderBal };
      },
      [sender.id, recipient.id]
    );

    await prisma.notification
      .create({
        data: {
          userId: recipient.id,
          title: "Wallet transfer received",
          body: `₦${amount.toLocaleString("en-NG")} from ${fromLabel}`,
          channel: "IN_APP",
        },
      })
      .catch(() => {});
    await invalidate(CacheTags.notifications(recipient.id), true).catch(() => {});
    // So the money shows on the recipient's open screens.
    await publishRealtime(userChannel(recipient.id), "tx:delivered", { orderRef, service: "TRANSFER", amount });

    return privateJson({
      ok: true,
      orderRef,
      balance: balanceAfter,
      recipient: local,
      recipientName: recipientDisplayName,
    });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      const replay = await prisma.transaction.findFirst({
        where: { idempotencyKey: idem, userId: sender.id },
      });
      if (replay?.status === "DELIVERED") {
        const balance = await getWalletBalance(sender.id, "MAIN");
        return privateJson({
          ok: true,
          replayed: true,
          orderRef: replay.orderRef,
          balance,
          recipient: local,
          recipientName: recipientDisplayName,
        });
      }
      return privateJson({ error: "Duplicate transfer request" }, { status: 409 });
    }
    if (e instanceof WalletError) {
      return privateJson(
        { error: e.message, code: e.code },
        { status: e.code === "INSUFFICIENT" ? 402 : 400 }
      );
    }
    return privateJson({ error: "Transfer failed" }, { status: 500 });
  }
}
