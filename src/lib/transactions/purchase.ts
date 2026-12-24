import { Prisma, type TxService } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isOrderRunning, makeIdempotencyKey, makeOrderRef } from "@/lib/order-ref";
import { detectNetwork, toLocalPhone } from "@/lib/phone";
import { MAX_AIRTIME_NGN, parseStrictAmount } from "@/lib/money";
import { debitWallet, WalletError } from "@/lib/wallet/service";
import { vtuRouter } from "@/lib/vtu/router";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { finishOrder, sanitizeCustomerError } from "@/lib/orders/finish";
import { isOpen } from "@/lib/orders/settle";
import { followOrder } from "@/lib/orders/watch";
import { priceRose, quoteAirtime, quotePlan, readPricingRules } from "@/lib/pricing/quote";

export type PurchaseInput = {
  userId: string;
  service: "AIRTIME" | "DATA";
  phone: string;
  /** Airtime to deliver, in naira. What it costs may differ. */
  amount?: number;
  /** The total the customer saw and agreed to. */
  expectedAmount?: number;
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
      attemptsLeft: pinCheck.attemptsLeft,
      retryAfterSec: pinCheck.retryAfterSec,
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
    if (existing.status === "DELIVERED" || isOrderRunning(existing)) {
      return {
        ok: true as const,
        transaction: serializeTx(existing),
        replayed: true,
        pending: existing.status !== "DELIVERED",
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

  const rules = await readPricingRules();
  let networkCode = input.networkCode?.trim().toUpperCase() || detectNetwork(local) || undefined;

  /** What leaves the wallet. */
  let amount = 0;
  /** Airtime sent to the phone. */
  let airtimeValue = 0;
  let faceValue: number | undefined;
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
          },
          include: { network: true },
          orderBy: { isActive: "desc" },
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

    const quote = quotePlan(rules, plan, user.role);
    if (!quote.ok) return quote;
    amount = quote.charge;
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
    const quote = quoteAirtime(rules, {
      networkCode: networkCode || "MTN",
      value: parsedAirtime,
      role: user.role,
    });
    if (!quote.ok) return quote;
    amount = quote.charge;
    airtimeValue = parsedAirtime;
    faceValue = quote.faceValue;
  }

  const rise = priceRose(amount, input.expectedAmount);
  if (rise) return rise;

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
        meta: planName
          ? JSON.stringify({ planName })
          : faceValue
            ? JSON.stringify({ faceValue })
            : null,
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
      if (concurrent && (concurrent.status === "DELIVERED" || isOrderRunning(concurrent))) {
        return {
          ok: true as const,
          transaction: serializeTx(concurrent),
          replayed: true,
          pending: concurrent.status !== "DELIVERED",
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
  tx = await prisma.transaction.update({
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
            amount: airtimeValue,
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

  const { order, balance } = await finishOrder(tx, vtuResult);
  if (!isOpen(order) && order.status !== "DELIVERED") {
    return {
      ok: false as const,
      error: sanitizeCustomerError(vtuResult.error),
      status: 502,
      code: "PROVIDER_FAILED",
      transaction: serializeTx(order),
      balance: balance ?? balanceAfter,
    };
  }
  if (isOpen(order)) followOrder(order.id);
  return {
    ok: true as const,
    pending: isOpen(order),
    transaction: serializeTx(order),
    balance: balanceAfter,
    ussdHint: await ussdForNetwork(networkCode),
  };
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
