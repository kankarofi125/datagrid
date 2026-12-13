import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { MAX_WALLET_FUND_NGN, parseStrictAmount } from "@/lib/money";
import { makeIdempotencyKey, makeOrderRef } from "@/lib/order-ref";
import { creditWalletInTx, runWalletTransaction } from "@/lib/wallet/service";
import { CacheTags, invalidate } from "@/lib/cache";

/**
 * Simulate Monnify bank transfer credit for the logged-in user.
 * Permanently blocked in NODE_ENV === "production".
 */
export async function POST(req: Request) {
  const { isPaymentSimulateMode } = await import("@/lib/payments/simulator");
  if (!isPaymentSimulateMode()) {
    return privateJson(
      {
        error:
          "Simulated transfers are only available in non-production PAYMENT_MODE=simulate",
      },
      { status: 403 }
    );
  }

  const { requireUser } = await import("@/lib/auth/session");
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const amount = parseStrictAmount(body.amount, {
    min: 100,
    max: MAX_WALLET_FUND_NGN,
  });
  if (amount === null) {
    return privateJson({ error: "Invalid amount" }, { status: 400 });
  }

  const orderRef = makeOrderRef();
  const idem = makeIdempotencyKey("mon");

  const { tx, balance } = await runWalletTransaction(
    async (db) => {
      const row = await db.transaction.create({
        data: {
          userId: session.userId!,
          service: "WALLET_FUND",
          status: "DELIVERED",
          amount,
          idempotencyKey: idem,
          orderRef,
          fundingProvider: "MONNIFY",
          deliveredAt: new Date(),
          statusTrail: JSON.stringify([
            {
              at: new Date().toISOString(),
              status: "DELIVERED",
              note: "Sim VA credit webhook",
            },
          ]),
        },
      });
      const bal = await creditWalletInTx(db, {
        userId: session.userId!,
        amount,
        transactionId: row.id,
        memo: "Monnify transfer (sim)",
      });
      return { tx: row, balance: bal };
    },
    [session.userId]
  );

  await prisma.notification.create({
    data: {
      userId: session.userId,
      transactionId: tx.id,
      title: "Wallet funded",
      body: `₦${amount.toLocaleString("en-NG")} via Monnify · ${orderRef}`,
      channel: "IN_APP",
    },
  });
  await invalidate(CacheTags.notifications(session.userId), true).catch(() => {});

  try {
    const { emailWalletFunded } = await import("@/lib/email/notify");
    await emailWalletFunded({
      userId: session.userId!,
      amount,
      orderRef,
      balance,
      method: "Monnify",
    });
  } catch (e) {
    console.error("[wallet/fund/sim] monnify email", e);
  }

  return privateJson({ ok: true, balance, orderRef });
}
