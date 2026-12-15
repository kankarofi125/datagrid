import { requireUser } from "@/lib/auth/session";
import { CacheKeys, CacheTags, invalidate } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { toKoboSafe } from "@/lib/money";
import { queryMonnifyPayment } from "@/lib/payments/monnify";
import { payrantCreditMode, verifyPayrantCheckout } from "@/lib/payments/payrant";
import { adminChannel, publishRealtime, userChannel } from "@/lib/realtime";
import {
  creditWalletInTx,
  getWalletBalance,
  runWalletTransaction,
} from "@/lib/wallet/service";

/**
 * Confirm a Payrant (or legacy Monnify) checkout payment after redirect or manual
 * "I've transferred" click, crediting atomically if the webhook hasn't already settled it.
 */
export async function GET(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const reference = (
    url.searchParams.get("reference") ||
    url.searchParams.get("orderRef") ||
    ""
  ).trim();
  if (!reference || reference.length > 128) {
    return privateJson({ error: "reference required" }, { status: 400 });
  }

  const tx = await prisma.transaction.findFirst({
    where: {
      userId: session.userId,
      fundingProvider: { in: ["PAYRANT", "MONNIFY"] },
      service: "WALLET_FUND",
      OR: [
        { fundingRef: reference },
        { idempotencyKey: reference },
        { orderRef: reference },
      ],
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
      provider: tx.fundingProvider,
    });
  }

  const provider = tx.fundingProvider === "PAYRANT" ? "PAYRANT" : "MONNIFY";
  let verifiedAmount = 0;
  let verifiedFee = 0;
  let paid = false;

  try {
    if (provider === "PAYRANT") {
      const refToVerify = tx.fundingRef || reference;
      const queried = await verifyPayrantCheckout(refToVerify);
      paid = queried.paid && queried.currencyCode === "NGN";
      const chosen =
        payrantCreditMode() === "gross"
          ? queried.amount
          : (queried.netAmount ?? queried.amount);
      verifiedAmount = toKoboSafe(chosen);
      verifiedFee = queried.fee;
    } else {
      const queried = await queryMonnifyPayment(tx.fundingRef || reference);
      paid = queried.paid && queried.currencyCode === "NGN";
      verifiedAmount = toKoboSafe(queried.amount);
    }
  } catch (e) {
    console.warn(
      "[wallet/fund/verify] query failed",
      provider,
      e instanceof Error ? e.message : e
    );
    return privateJson({
      ok: false,
      pending: true,
      orderRef: tx.orderRef,
      provider,
    });
  }

  if (!paid || !Number.isFinite(verifiedAmount) || verifiedAmount <= 0) {
    return privateJson({
      ok: false,
      pending: true,
      orderRef: tx.orderRef,
      provider,
    });
  }

  const providerLabel = provider === "PAYRANT" ? "Payrant" : "Monnify";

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
          ...(verifiedFee > 0 ? { cost: verifiedFee } : {}),
          deliveredAt: new Date(),
          statusTrail: JSON.stringify([
            {
              at: new Date().toISOString(),
              status: "DELIVERED",
              note: tx.fundingRef || reference,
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
        memo: `${providerLabel} checkout`,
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
      provider,
    });
  }

  await invalidate([
    CacheKeys.wallet(session.userId),
    CacheKeys.notifications(session.userId),
    CacheKeys.dashboard(session.userId),
  ]).catch(() => {});
  await invalidate([CacheTags.wallet(session.userId), CacheTags.admin], true).catch(
    () => {}
  );
  await publishRealtime(userChannel(session.userId), "wallet:funded", {
    orderRef: tx.orderRef,
    amount: verifiedAmount,
    balance: outcome.balance,
    provider,
  }).catch(() => {});
  await publishRealtime(adminChannel(), "tx:delivered", {
    orderRef: tx.orderRef,
    service: "WALLET_FUND",
  }).catch(() => {});

  try {
    const { emailWalletFunded } = await import("@/lib/email/notify");
    await emailWalletFunded({
      userId: session.userId,
      amount: verifiedAmount,
      orderRef: tx.orderRef,
      balance: outcome.balance,
      method: providerLabel,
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
    provider,
  });
}
