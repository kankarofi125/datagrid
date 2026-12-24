import { Prisma, type TxService } from "@prisma/client";
import { prisma } from "@/lib/db";
import { makeIdempotencyKey, makeOrderRef } from "@/lib/order-ref";
import { detectNetwork, toLocalPhone } from "@/lib/phone";
import { MAX_AIRTIME_NGN, parseStrictAmount } from "@/lib/money";
import { debitWallet, WalletError } from "@/lib/wallet/service";
import { vtuRouter } from "@/lib/vtu/router";
import { finishOrder, sanitizeCustomerError } from "@/lib/orders/finish";
import { isOpen } from "@/lib/orders/settle";
import { followOrder } from "@/lib/orders/watch";
import { quoteAirtime, quotePlan, readPricingRules } from "@/lib/pricing/quote";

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
      ? await prisma.plan.findUnique({
          where: { id: input.planId },
          include: { network: true },
        })
      : null;
    if (!plan) return { ok: false as const, error: "Plan not found", status: 400 };
    const quote = quotePlan(rules, plan, user.role);
    if (!quote.ok) return quote;
    amount = quote.charge;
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
        meta: JSON.stringify({ planName, faceValue, scheduled: true }),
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
  tx = await prisma.transaction.update({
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

  // The schedule runner writes its own notice for each run.
  const { order } = await finishOrder(tx, vtuResult, { notice: false });
  const transaction = {
    id: order.id,
    orderRef: order.orderRef,
    status: order.status,
    amount: Number(order.amount),
    phone: order.phone,
  };
  if (!isOpen(order) && order.status !== "DELIVERED") {
    return {
      ok: false as const,
      error: sanitizeCustomerError(vtuResult.error),
      status: 502,
      transaction,
    };
  }
  if (isOpen(order)) followOrder(order.id);
  return { ok: true as const, pending: isOpen(order), transaction, balance: balanceAfter };
}
