import { Prisma, type TxService } from "@prisma/client";
import { prisma } from "@/lib/db";
import { makeIdempotencyKey, makeOrderRef } from "@/lib/order-ref";
import { detectNetwork, toLocalPhone } from "@/lib/phone";
import { MAX_AIRTIME_NGN, parseStrictAmount } from "@/lib/money";
import {
  creditWalletInTx,
  debitWallet,
  runWalletTransaction,
  WalletError,
} from "@/lib/wallet/service";
import { vtuRouter } from "@/lib/vtu/router";
import {
  awardPurchaseCommission,
  maybeSignupBonus,
  trackVolumeAndMaybePromote,
} from "@/lib/commissions";
import { CacheKeys, CacheTags, invalidate } from "@/lib/cache";

/** Wallet purchase without PIN — only for trusted atomic schedule runner */
export async function purchaseScheduled(input: {
  userId: string;
  service: "AIRTIME" | "DATA";
  phone: string;
  amount?: number;
  planId?: string;
  networkCode?: string;
  idempotencyKey?: string;
}) {
  const local = toLocalPhone(input.phone);
  if (!local) {
    return { ok: false as const, error: "Invalid phone", status: 400 };
  }

  const user = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!user) return { ok: false as const, error: "User not found", status: 404 };
  if (!user.isActive) {
    return { ok: false as const, error: "Account suspended", status: 403 };
  }

  let networkCode = input.networkCode?.trim().toUpperCase() || detectNetwork(local) || undefined;
  let amount = 0;
  let planId: string | null = null;
  let planName: string | undefined;
  let providerPlanCode = "DEMO";
  let planSizeMb = 0;
  let planValidityDays = 0;
  let planType: string | undefined;

  const isAgent =
    user.role === "AGENT" || user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  if (input.service === "DATA") {
    const plan = input.planId
      ? await prisma.plan.findFirst({
          where: { id: input.planId, isActive: true },
          include: { network: true },
        })
      : null;
    if (!plan) return { ok: false as const, error: "Plan not found", status: 400 };
    const price = parseStrictAmount(
      isAgent ? Number(plan.resellerPrice) : Number(plan.retailPrice),
      { min: 1 }
    );
    if (price === null) {
      return { ok: false as const, error: "Invalid plan price", status: 500 };
    }
    amount = price;
    planId = plan.id;
    planName = plan.name;
    providerPlanCode = plan.providerCode || plan.id;
    planSizeMb = plan.sizeMb;
    planValidityDays = plan.validityDays;
    planType = String(plan.type);
    networkCode = plan.network.code.toUpperCase();
  } else {
    const parsedAirtime = parseStrictAmount(input.amount, {
      min: 100,
      max: MAX_AIRTIME_NGN,
    });
    if (parsedAirtime === null) {
      return { ok: false as const, error: "Airtime amount must be at least ₦100", status: 400 };
    }
    amount = parsedAirtime;
  }

  const idempotencyKey =
    input.idempotencyKey || `${input.userId}:${makeIdempotencyKey("sched")}`;

  const existing = await prisma.transaction.findFirst({
    where: { idempotencyKey, userId: input.userId },
  });
  if (existing) {
    return {
      ok: existing.status === "DELIVERED" || existing.status === "PROCESSING",
      error: existing.failureReason || undefined,
      status: existing.status === "DELIVERED" ? 200 : 409,
      transaction: {
        id: existing.id,
        orderRef: existing.orderRef,
        status: existing.status,
        amount: Number(existing.amount),
        phone: existing.phone,
      },
    };
  }

  const orderRef = makeOrderRef();
  const steps = [
    { at: new Date().toISOString(), status: "PENDING", note: "Scheduled run" },
  ];

  let tx;
  try {
    tx = await prisma.transaction.create({
      data: {
        userId: input.userId,
        service: input.service as TxService,
        status: "PENDING",
        amount,
        phone: local,
        networkCode: networkCode ? String(networkCode) : null,
        planId,
        idempotencyKey,
        orderRef,
        meta: planName
          ? JSON.stringify({ planName, scheduled: true })
          : JSON.stringify({ scheduled: true }),
        statusTrail: JSON.stringify(steps),
      },
    });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return { ok: false as const, error: "Duplicate scheduled run", status: 409 };
    }
    throw e;
  }

  let balanceAfter: number;
  try {
    balanceAfter = await debitWallet({
      userId: input.userId,
      amount,
      transactionId: tx.id,
      memo: `Scheduled ${input.service}`,
    });
  } catch (e) {
    await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        status: "FAILED",
        failureReason: e instanceof WalletError ? e.message : "Wallet error",
      },
    });
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Wallet error",
      status: 402,
    };
  }

  steps.push({
    at: new Date().toISOString(),
    status: "PROCESSING",
    note: `Debited · ₦${balanceAfter}`,
  });
  await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: "PROCESSING", statusTrail: JSON.stringify(steps) },
  });

  let vtuResult;
  try {
    vtuResult =
      input.service === "DATA"
        ? await vtuRouter.buyData({
            network: String(networkCode || "MTN"),
            phone: local,
            planCode: providerPlanCode,
            amount,
            idempotencyKey,
            sizeMb: planSizeMb,
            validityDays: planValidityDays,
            planType,
            planName,
          })
        : await vtuRouter.buyAirtime({
            network: String(networkCode || "MTN"),
            phone: local,
            amount,
            idempotencyKey,
          });
  } catch (e) {
    vtuResult = {
      success: false,
      ambiguous: true,
      retryable: false,
      error: e instanceof Error ? e.message : "Provider call interrupted",
      providerCode: "ROUTER_DATA",
    };
  }

  const provider = await prisma.provider.findUnique({
    where: { code: vtuResult.providerCode },
  });
  const providerMeta = vtuResult.raw ? JSON.stringify(vtuResult.raw) : null;

  // Ambiguous/pending provider outcome: keep in PROCESSING for reconciliation (no auto-refund).
  if (!vtuResult.success && (vtuResult.ambiguous || vtuResult.retryable === false)) {
    const pendingTx = await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        status: "PROCESSING",
        providerId: provider?.id,
        providerRef: vtuResult.providerRef || null,
        providerMeta,
        failureReason: vtuResult.error || null,
        statusTrail: JSON.stringify([
          ...steps,
          { at: new Date().toISOString(), status: "PROCESSING", note: "Awaiting confirmation" },
        ]),
      },
    });
    return {
      ok: true as const,
      pending: true,
      transaction: {
        id: pendingTx.id,
        orderRef: pendingTx.orderRef,
        status: pendingTx.status,
        amount: Number(pendingTx.amount),
        phone: pendingTx.phone,
      },
      balance: balanceAfter,
    };
  }

  if (!vtuResult.success) {
    await runWalletTransaction(
      async (db) => {
        const claimed = await db.transaction.updateMany({
          where: { id: tx.id, status: "PROCESSING" },
          data: {
            status: "REFUNDED",
            failureReason: vtuResult.error,
            providerId: provider?.id,
            providerRef: vtuResult.providerRef || null,
            providerMeta,
            statusTrail: JSON.stringify([
              ...steps,
              {
                at: new Date().toISOString(),
                status: "REFUNDED",
                note: vtuResult.error,
              },
            ]),
          },
        });
        if (claimed.count === 1) {
          await creditWalletInTx(db, {
            userId: input.userId,
            amount,
            transactionId: tx.id,
            memo: `Refund ${orderRef}`,
          });
        }
      },
      [input.userId]
    );
    return { ok: false as const, error: vtuResult.error || "Failed", status: 502 };
  }

  const delivered = await prisma.transaction.update({
    where: { id: tx.id },
    data: {
      status: "DELIVERED",
      providerId: provider?.id,
      providerRef: vtuResult.providerRef,
      providerMeta,
      cost: vtuResult.costNgn ?? null,
      deliveredAt: new Date(),
      statusTrail: JSON.stringify([
        ...steps,
        {
          at: new Date().toISOString(),
          status: "DELIVERED",
          note: "Scheduled success",
        },
      ]),
    },
  });

  await trackVolumeAndMaybePromote({ userId: input.userId, amount });
  await awardPurchaseCommission({
    buyerId: input.userId,
    amount,
    transactionId: delivered.id,
    cost: delivered.cost != null ? Number(delivered.cost) : null,
  });
  await maybeSignupBonus({ userId: input.userId, transactionId: delivered.id });

  await invalidate([CacheKeys.wallet(input.userId)]).catch(() => {});
  await invalidate(
    [CacheTags.wallet(input.userId), CacheTags.analytics, CacheTags.admin],
    true
  ).catch(() => {});

  try {
    const { emailPurchaseDelivered } = await import("@/lib/email/notify");
    await emailPurchaseDelivered({
      userId: input.userId,
      amount,
      orderRef: delivered.orderRef,
      service: delivered.service,
      phone: delivered.phone,
    });
  } catch (e) {
    console.error("[purchase-scheduled] email notify", e);
  }

  return {
    ok: true as const,
    transaction: {
      id: delivered.id,
      orderRef: delivered.orderRef,
      status: delivered.status,
      amount: Number(delivered.amount),
      phone: delivered.phone,
    },
    balance: balanceAfter,
  };
}
