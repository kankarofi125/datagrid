import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { toKoboSafe } from "@/lib/money";
import { queryMonnifyPayment } from "@/lib/payments/monnify";
import {
  creditWalletInTx,
  getWalletBalance,
  runWalletTransaction,
} from "@/lib/wallet/service";

/**
 * After Monnify checkout redirect, confirm payment and credit atomically if
 * the webhook has not already credited it.
 */
export async function GET(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const reference = (url.searchParams.get("reference") || "").trim();
  if (!reference || reference.length > 128) {
    return privateJson({ error: "reference required" }, { status: 400 });
  }

  const tx = await prisma.transaction.findFirst({
    where: {
      userId: session.userId,
      fundingProvider: "MONNIFY",
      service: "WALLET_FUND",
      OR: [{ fundingRef: reference }, { idempotencyKey: reference }],
    },
  });
  if (!tx) {
    return privateJson({ error: "Payment not found" }, { status: 404 });
  }
  if (tx.status === "DELIVERED") {
    const balance = await getWalletBalance(session.userId, "MAIN");
    return privateJson({
      ok: true,
      alreadyCredited: true,
      orderRef: tx.orderRef,
      amount: Number(tx.amount),
      balance,
    });
  }

  let queried;
  try {
    queried = await queryMonnifyPayment(reference);
  } catch (e) {
    console.warn(
      "[wallet/fund/verify] query failed",
      e instanceof Error ? e.message : e
    );
    return privateJson({
      ok: false,
      pending: true,
      orderRef: tx.orderRef,
    });
  }

  if (!queried.paid || queried.currencyCode !== "NGN") {
    return privateJson({
      ok: false,
      pending: true,
      orderRef: tx.orderRef,
    });
  }

  const verifiedAmount = toKoboSafe(queried.amount);
  if (!Number.isFinite(verifiedAmount) || verifiedAmount <= 0) {
    return privateJson({
      ok: false,
      pending: true,
      orderRef: tx.orderRef,
    });
  }

  // Atomic conditional state transition + credit in a single DB transaction.
  const outcome = await runWalletTransaction(
    async (db) => {
      const claimed = await db.transaction.updateMany({
        where: {
          id: tx.id,
          userId: session.userId,
          status: { in: ["PENDING", "PROCESSING"] },
        },
        data: {
          status: "DELIVERED",
          amount: verifiedAmount,
          deliveredAt: new Date(),
          statusTrail: JSON.stringify([
            {
              at: new Date().toISOString(),
              status: "DELIVERED",
              note: reference,
            },
          ]),
        },
      });
      if (claimed.count !== 1) {
        return { alreadyCredited: true as const, balance: 0 };
      }

      const balance = await creditWalletInTx(db, {
        userId: session.userId!,
        amount: verifiedAmount,
        transactionId: tx.id,
        memo: "Monnify checkout",
      });
      return { alreadyCredited: false as const, balance };
    },
    [session.userId]
  );

  if (outcome.alreadyCredited) {
    const balance = await getWalletBalance(session.userId, "MAIN");
    return privateJson({
      ok: true,
      alreadyCredited: true,
      orderRef: tx.orderRef,
      amount: verifiedAmount,
      balance,
    });
  }

  try {
    const { emailWalletFunded } = await import("@/lib/email/notify");
    await emailWalletFunded({
      userId: session.userId,
      amount: verifiedAmount,
      orderRef: tx.orderRef,
      balance: outcome.balance,
      method: "Monnify",
    });
  } catch (e) {
    console.error("[wallet/fund/verify] email", e);
  }

  return privateJson({
    ok: true,
    credited: true,
    orderRef: tx.orderRef,
    amount: verifiedAmount,
    balance: outcome.balance,
  });
}
