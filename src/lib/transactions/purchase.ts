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
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { invalidate, CacheKeys, CacheTags } from "@/lib/cache";
import { publishRealtime, userChannel, adminChannel } from "@/lib/realtime";
import {
  awardPurchaseCommission,
  maybeSignupBonus,
  trackVolumeAndMaybePromote,
} from "@/lib/commissions";

export type PurchaseInput = {
  userId: string;
  service: "AIRTIME" | "DATA";
  phone: string;
  amount?: number;
  planId?: string;
  networkCode?: string;
  pin: string;
  idempotencyKey?: string;
};

type TrailStep = { at: string; status: string; note?: string };

function trail(steps: TrailStep[]) {
  return JSON.stringify(steps);
}

function step(status: string, note?: string): TrailStep {
  return { at: new Date().toISOString(), status, note };
}

function sanitizeCustomerError(err?: string): string {
  if (!err) return "Delivery failed — wallet refunded";
  if (/cost\s*₦|exceeds charged|APIKey|UserID|token=/i.test(err)) {
    return "Delivery could not be completed — wallet refunded";
  }
  return err.slice(0, 220);
}

export async function purchaseWithWallet(input: PurchaseInput) {
  const local = toLocalPhone(input.phone);
  if (!local) {
    return {
      ok: false as const,
      error: "Invalid Nigerian phone number",
      status: 400,
    };
  }

  const user = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!user) {
    return { ok: false as const, error: "User not found", status: 404 };
  }
  if (!user.isActive) {
    return { ok: false as const, error: "Account suspended", status: 403 };
  }

  const pinCheck = await verifyTransactionPinWithLockout(
    input.userId,
    input.pin,
    user.pinHash
  );
  if (!pinCheck.ok) {
    return {
      ok: false as const,
      error: pinCheck.error,
      status: pinCheck.status,
      code: pinCheck.code,
    };
  }

  const rawIdem = (input.idempotencyKey || "").trim().slice(0, 80) || makeIdempotencyKey("buy");
  const idempotencyKey = rawIdem.startsWith(`${input.userId}:`)
    ? rawIdem
    : `${input.userId}:${rawIdem}`;

  const existing = await prisma.transaction.findFirst({
    where: { idempotencyKey, userId: input.userId },
  });
  if (existing) {
    if (existing.status === "DELIVERED" || existing.status === "PROCESSING") {
      return {
        ok: true as const,
        transaction: serializeTx(existing),
        replayed: true,
        pending: existing.status === "PROCESSING",
      };
    }
    return {
      ok: false as const,
      error: existing.failureReason || "Previous attempt failed. Start a new order.",
      status: 409,
      code: "IDEMPOTENCY_FAILED",
      transaction: serializeTx(existing),
    };
  }

  let networkCode = input.networkCode?.trim().toUpperCase() || detectNetwork(local) || undefined;

  let amount = 0;
  let planId: string | null = null;
  let planName: string | undefined;
  let providerPlanCode = "DEMO";
  let planSizeMb = 0;
  let planValidityDays = 0;
  let planType: string | undefined;

  if (input.service === "DATA") {
    const plan = input.planId
      ? await prisma.plan.findFirst({
          where: {
            OR: [{ id: input.planId }, { providerCode: input.planId }],
            isActive: true,
          },
          include: { network: true },
        })
      : null;
    if (!plan) {
      return {
        ok: false as const,
        error: "Select a valid data plan",
        status: 400,
      };
    }
    // Always enforce plan's authoritative network (prevents cross-network pricing arbitrage).
    const planNetwork = plan.network.code.toUpperCase();
    if (input.networkCode && input.networkCode.trim().toUpperCase() !== planNetwork) {
      return {
        ok: false as const,
        error: `Selected plan belongs to ${planNetwork}, not ${input.networkCode}`,
        status: 400,
      };
    }
    networkCode = planNetwork;

    const isAgent =
      user.role === "AGENT" ||
      user.role === "ADMIN" ||
      user.role === "SUPER_ADMIN";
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
  } else {
    const parsedAirtime = parseStrictAmount(input.amount, {
      min: 100,
      max: MAX_AIRTIME_NGN,
    });
    if (parsedAirtime === null) {
      return {
        ok: false as const,
        error: `Airtime must be between ₦100 and ₦${MAX_AIRTIME_NGN.toLocaleString("en-NG")}`,
        status: 400,
      };
    }
    amount = parsedAirtime;
  }

  const orderRef = makeOrderRef();
  const steps: TrailStep[] = [step("PENDING", "Order created")];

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
        isGuest: false,
        statusTrail: trail(steps),
        meta: planName ? JSON.stringify({ planName }) : null,
      },
    });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      const concurrent = await prisma.transaction.findFirst({
        where: { idempotencyKey, userId: input.userId },
      });
      if (concurrent && (concurrent.status === "DELIVERED" || concurrent.status === "PROCESSING")) {
        return {
          ok: true as const,
          transaction: serializeTx(concurrent),
          replayed: true,
          pending: concurrent.status === "PROCESSING",
        };
      }
      return {
        ok: false as const,
        error: "Duplicate order request. Please retry.",
        status: 409,
      };
    }
    throw e;
  }

  // Debit wallet
  let balanceAfter: number;
  try {
    balanceAfter = await debitWallet({
      userId: input.userId,
      amount,
      transactionId: tx.id,
      memo: `${input.service} ${local}`,
    });
  } catch (e) {
    await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        status: "FAILED",
        failureReason: e instanceof WalletError ? e.message : "Wallet error",
        statusTrail: trail([
          ...steps,
          step("FAILED", e instanceof Error ? e.message : "Wallet error"),
        ]),
      },
    });
    if (e instanceof WalletError && e.code === "INSUFFICIENT") {
      return {
        ok: false as const,
        error: e.message,
        status: 402,
        code: "INSUFFICIENT",
      };
    }
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Wallet debit failed",
      status: 400,
    };
  }

  steps.push(step("PROCESSING", `Wallet debited · balance ₦${balanceAfter}`));
  await prisma.transaction.update({
    where: { id: tx.id },
    data: {
      status: "PROCESSING",
      statusTrail: trail(steps),
    },
  });

  // VTU provider fulfillment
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

  // Ambiguous / pending provider outcome: DO NOT auto-refund — keep in PROCESSING for reconciliation.
  if (!vtuResult.success && (vtuResult.ambiguous || vtuResult.retryable === false)) {
    steps.push(step("PROCESSING", "Awaiting provider confirmation"));
    const pendingTx = await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        status: "PROCESSING",
        providerId: provider?.id,
        providerRef: vtuResult.providerRef || null,
        providerMeta,
        failureReason: vtuResult.error || null,
        statusTrail: trail(steps),
      },
    });
    return {
      ok: true as const,
      pending: true,
      transaction: serializeTx(pendingTx),
      balance: balanceAfter,
      ussdHint: await ussdForNetwork(networkCode),
    };
  }

  // Definitive failure — atomically transition PROCESSING → REFUNDED and credit wallet.
  if (!vtuResult.success) {
    steps.push(step("FAILED", sanitizeCustomerError(vtuResult.error)));
    const { refundBal, failed } = await runWalletTransaction(
      async (db) => {
        const claimed = await db.transaction.updateMany({
          where: { id: tx.id, status: "PROCESSING" },
          data: {
            status: "REFUNDED",
            failureReason: sanitizeCustomerError(vtuResult.error),
            providerId: provider?.id,
            providerRef: vtuResult.providerRef || null,
            providerMeta,
          },
        });
        if (claimed.count !== 1) {
          const current = await db.transaction.findUnique({ where: { id: tx.id } });
          return { refundBal: balanceAfter, failed: current || tx };
        }
        const nextBal = await creditWalletInTx(db, {
          userId: input.userId,
          amount,
          transactionId: tx.id,
          memo: `Refund ${orderRef}`,
        });
        steps.push(step("REFUNDED", `Auto-refund · balance ₦${nextBal}`));
        const updated = await db.transaction.update({
          where: { id: tx.id },
          data: { statusTrail: trail(steps) },
        });
        return { refundBal: nextBal, failed: updated };
      },
      [input.userId]
    );

    return {
      ok: false as const,
      error: sanitizeCustomerError(vtuResult.error),
      status: 502,
      code: "PROVIDER_FAILED",
      transaction: serializeTx(failed),
      balance: refundBal,
    };
  }

  steps.push(step("DELIVERED", vtuResult.providerRef || vtuResult.providerCode));
  const delivered = await prisma.transaction.update({
    where: { id: tx.id },
    data: {
      status: "DELIVERED",
      providerId: provider?.id,
      providerRef: vtuResult.providerRef,
      providerMeta,
      token: vtuResult.token,
      deliveredAt: new Date(),
      statusTrail: trail(steps),
      cost: vtuResult.costNgn ?? null,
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

  await prisma.notification.create({
    data: {
      userId: input.userId,
      transactionId: delivered.id,
      channel: "IN_APP",
      title: `${input.service} delivered`,
      body: `${planName || formatService(input.service)} to ${local} · ${orderRef}`,
    },
  });

  try {
    const { emailPurchaseDelivered } = await import("@/lib/email/notify");
    await emailPurchaseDelivered({
      userId: input.userId,
      amount,
      orderRef,
      service: input.service,
      phone: local,
      planName,
      networkCode,
      token: vtuResult.token,
    });
  } catch (e) {
    console.error("[purchase] email notify", e);
  }

  try {
    await invalidate([
      CacheKeys.wallet(input.userId),
      CacheKeys.notifications(input.userId),
      CacheKeys.analytics(7),
      CacheKeys.analytics(14),
      CacheKeys.analytics(30),
    ]);
    await invalidate(
      [
        CacheTags.wallet(input.userId),
        CacheTags.analytics,
        CacheTags.admin,
      ],
      true
    );
    await publishRealtime(userChannel(input.userId), "tx:delivered", {
      orderRef,
      service: input.service,
      amount: Number(delivered.amount),
    });
    await publishRealtime(adminChannel(), "tx:delivered", {
      orderRef,
      service: input.service,
    });
  } catch {
    /* non-fatal */
  }

  return {
    ok: true as const,
    transaction: serializeTx(delivered),
    balance: balanceAfter,
    ussdHint: await ussdForNetwork(networkCode),
  };
}

function formatService(s: string) {
  return s === "DATA" ? "Data" : "Airtime";
}

async function ussdForNetwork(code?: string | null) {
  if (!code) return null;
  const n = await prisma.network.findUnique({ where: { code: String(code) } });
  return n?.ussdBalance || null;
}

function serializeTx(t: {
  id: string;
  orderRef: string;
  status: string;
  service: string;
  amount: unknown;
  phone: string | null;
  networkCode: string | null;
  token: string | null;
  statusTrail: string;
  deliveredAt: Date | null;
  failureReason: string | null;
  meta: string | null;
}) {
  let trailParsed: TrailStep[] = [];
  try {
    trailParsed = JSON.parse(t.statusTrail);
  } catch {
    trailParsed = [];
  }
  let meta: unknown = null;
  try {
    meta = t.meta ? JSON.parse(t.meta) : null;
  } catch {
    meta = null;
  }
  return {
    id: t.id,
    orderRef: t.orderRef,
    status: t.status,
    service: t.service,
    amount: Number(t.amount),
    phone: t.phone,
    networkCode: t.networkCode,
    token: t.token,
    statusTrail: trailParsed,
    deliveredAt: t.deliveredAt,
    failureReason: t.failureReason,
    meta,
  };
}
