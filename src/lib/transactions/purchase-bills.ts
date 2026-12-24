import { Prisma, type TxService } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isOrderRunning, makeIdempotencyKey, makeOrderRef } from "@/lib/order-ref";
import { toLocalPhone } from "@/lib/phone";
import { parseStrictAmount } from "@/lib/money";
import { debitWallet, WalletError } from "@/lib/wallet/service";
import { vtuRouter } from "@/lib/vtu/router";
import type { VTUResult } from "@/lib/vtu/types";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { finishOrder, sanitizeCustomerError } from "@/lib/orders/finish";
import { isOpen } from "@/lib/orders/settle";
import { followOrder } from "@/lib/orders/watch";
import {
  offSale,
  priceRose,
  quoteElectricity,
  readPricingRules,
  rolePrice,
  serviceOff,
  type Refusal,
} from "@/lib/pricing/quote";
import type { PricingRules } from "@/lib/pricing/rules";

type TrailStep = { at: string; status: string; note?: string };

function trail(steps: TrailStep[]) {
  return JSON.stringify(steps);
}
function step(status: string, note?: string): TrailStep {
  return { at: new Date().toISOString(), status, note };
}

async function assertUserPin(userId: string, pin: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { ok: false as const, error: "User not found", status: 404 };
  if (!user.isActive) {
    return { ok: false as const, error: "Account suspended", status: 403 };
  }
  const check = await verifyTransactionPinWithLockout(userId, pin, user.pinHash);
  if (!check.ok) {
    return {
      ok: false as const,
      error: check.error,
      status: check.status,
      code: check.code,
      attemptsLeft: check.attemptsLeft,
      retryAfterSec: check.retryAfterSec,
    };
  }
  return { ok: true as const, user };
}

async function contactPhone(userId: string): Promise<string | undefined> {
  const me = await prisma.user.findUnique({
    where: { id: userId },
    select: { phone: true, phoneLocal: true },
  });
  if (!me) return undefined;
  return me.phoneLocal || toLocalPhone(me.phone) || undefined;
}

function serializeTx(t: {
  id: string;
  orderRef: string;
  status: string;
  service: string;
  amount: unknown;
  phone: string | null;
  networkCode: string | null;
  meterNumber: string | null;
  smartCardNumber: string | null;
  customerName: string | null;
  token: string | null;
  packageCode: string | null;
  statusTrail: string;
  deliveredAt: Date | null;
  failureReason: string | null;
  meta: string | null;
  billerId: string | null;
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
    meterNumber: t.meterNumber,
    smartCardNumber: t.smartCardNumber,
    customerName: t.customerName,
    token: t.token,
    packageCode: t.packageCode,
    statusTrail: trailParsed,
    deliveredAt: t.deliveredAt,
    failureReason: t.failureReason,
    meta,
    billerId: t.billerId,
  };
}

/** What to charge and what to send, worked out once the buyer is known. */
type BillOrder = {
  ok: true;
  /** What leaves the wallet. */
  charge: number;
  fields: {
    phone?: string | null;
    meterNumber?: string | null;
    smartCardNumber?: string | null;
    customerName?: string | null;
    packageCode?: string | null;
    billerId?: string | null;
    meta?: Record<string, unknown> & { faceValue?: number };
  };
  execute: (idempotencyKey: string) => Promise<VTUResult & { providerCode: string }>;
};

type PlainRefusal = { ok: false; error: string; status: number };

async function runWalletPurchase(opts: {
  userId: string;
  service: TxService;
  pin: string;
  idempotencyKey?: string;
  /** The total the customer saw and agreed to. */
  expectedAmount?: number;
  /**
   * Runs after the repeat check: an order that already went through must be found again
   * even if its price has changed or it has been switched off since.
   */
  prepare: (role: string, rules: PricingRules) => Promise<BillOrder | Refusal | PlainRefusal>;
}) {
  const pinCheck = await assertUserPin(opts.userId, opts.pin);
  if (!pinCheck.ok) return pinCheck;

  // Scope idempotency key strictly to opts.userId to prevent cross-user IDOR / key squatting.
  const rawIdem =
    (opts.idempotencyKey || "").trim().slice(0, 80) || makeIdempotencyKey("bill");
  const idempotencyKey = rawIdem.startsWith(`${opts.userId}:`)
    ? rawIdem
    : `${opts.userId}:${rawIdem}`;

  const existing = await prisma.transaction.findFirst({
    where: { idempotencyKey, userId: opts.userId },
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

  const order = await opts.prepare(pinCheck.user.role, await readPricingRules());
  if (!order.ok) return order;
  const { fields } = order;
  const amount = parseStrictAmount(order.charge, { min: 50, max: 500_000 });
  if (amount === null) {
    return { ok: false as const, error: "Invalid amount", status: 400 };
  }
  const rise = priceRose(amount, opts.expectedAmount);
  if (rise) return rise;

  const orderRef = makeOrderRef();
  const steps: TrailStep[] = [step("PENDING", "Order created")];

  let tx;
  try {
    tx = await prisma.transaction.create({
      data: {
        userId: opts.userId,
        service: opts.service,
        status: "PENDING",
        amount,
        phone: fields.phone || null,
        meterNumber: fields.meterNumber || null,
        smartCardNumber: fields.smartCardNumber || null,
        customerName: fields.customerName || null,
        packageCode: fields.packageCode || null,
        billerId: fields.billerId || null,
        idempotencyKey,
        orderRef,
        isGuest: false,
        statusTrail: trail(steps),
        meta: fields.meta ? JSON.stringify(fields.meta) : null,
      },
    });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      const concurrent = await prisma.transaction.findFirst({
        where: { idempotencyKey, userId: opts.userId },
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
        error: "Duplicate bill request. Please retry.",
        status: 409,
      };
    }
    throw e;
  }

  let balanceAfter: number;
  try {
    balanceAfter = await debitWallet({
      userId: opts.userId,
      amount,
      transactionId: tx.id,
      memo: `${opts.service} ${orderRef}`,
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

  steps.push(step("PROCESSING", `Wallet debited · ₦${balanceAfter}`));
  tx = await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: "PROCESSING", statusTrail: trail(steps) },
  });

  let result;
  try {
    result = await order.execute(idempotencyKey);
  } catch (e) {
    result = {
      success: false,
      ambiguous: true,
      retryable: false,
      error: e instanceof Error ? e.message : "Provider call interrupted",
      providerCode: "ROUTER_DATA",
    };
  }

  const { order: done, balance } = await finishOrder(tx, result);
  if (!isOpen(done) && done.status !== "DELIVERED") {
    return {
      ok: false as const,
      error: sanitizeCustomerError(result.error),
      status: 502,
      code: "PROVIDER_FAILED",
      transaction: serializeTx(done),
      balance: balance ?? balanceAfter,
    };
  }
  if (isOpen(done)) followOrder(done.id);
  return {
    ok: true as const,
    pending: isOpen(done),
    transaction: serializeTx(done),
    balance: balanceAfter,
  };
}

export async function purchaseElectricity(input: {
  userId: string;
  billerCode: string;
  meter: string;
  meterType?: "prepaid" | "postpaid";
  /** Electricity to buy, in naira. A service charge may come on top. */
  amount: number;
  expectedAmount?: number;
  pin: string;
  customerName?: string;
  idempotencyKey?: string;
}) {
  const meter = input.meter.replace(/\D/g, "");
  if (!/^\d{10,16}$/.test(meter)) {
    return {
      ok: false as const,
      error: "Meter / account number must be 10–16 digits",
      status: 400,
    };
  }
  const meterType: "prepaid" | "postpaid" =
    input.meterType === "postpaid" ? "postpaid" : "prepaid";
  const value = parseStrictAmount(input.amount, { min: 500, max: 200_000 });
  if (value === null) {
    return {
      ok: false as const,
      error: "Electricity amount must be ₦500 – ₦200,000",
      status: 400,
    };
  }

  return runWalletPurchase({
    userId: input.userId,
    service: "ELECTRICITY",
    pin: input.pin,
    idempotencyKey: input.idempotencyKey,
    expectedAmount: input.expectedAmount,
    prepare: async (role, rules) => {
      const biller = await prisma.biller.findFirst({
        where: { code: input.billerCode.toUpperCase(), category: "ELECTRICITY" },
      });
      if (!biller) return { ok: false, error: "Unknown DisCo", status: 400 };
      const quote = quoteElectricity(rules, { discoCode: biller.code, value, role });
      if (!quote.ok) return quote;
      if (!biller.isActive) return offSale(`${biller.name} is not available right now.`);
      return {
        ok: true,
        charge: quote.charge,
        fields: {
          meterNumber: meter,
          customerName: input.customerName,
          billerId: biller.id,
          meta: {
            disco: biller.code,
            discoName: biller.name,
            meterType,
            ...(quote.faceValue ? { faceValue: quote.faceValue } : null),
          },
        },
        execute: async (idem) =>
          vtuRouter.buyToken({
            disco: biller.code,
            meter,
            meterType,
            amount: value,
            idempotencyKey: idem,
            phone: await contactPhone(input.userId),
          }),
      };
    },
  });
}

export async function purchaseCable(input: {
  userId: string;
  billerCode: string;
  smartCard: string;
  packageCode: string;
  expectedAmount?: number;
  pin: string;
  customerName?: string;
  idempotencyKey?: string;
}) {
  const card = input.smartCard.replace(/\D/g, "");
  if (card.length < 10) {
    return {
      ok: false as const,
      error: "Invalid smartcard / IUC number",
      status: 400,
    };
  }

  return runWalletPurchase({
    userId: input.userId,
    service: "CABLE",
    pin: input.pin,
    idempotencyKey: input.idempotencyKey,
    expectedAmount: input.expectedAmount,
    prepare: async (role, rules) => {
      const off = serviceOff(rules, "CABLE");
      if (off) return off;
      const biller = await prisma.biller.findFirst({
        where: { code: input.billerCode.toUpperCase(), category: "CABLE" },
        include: { packages: { where: { code: input.packageCode } } },
      });
      if (!biller) return { ok: false, error: "Unknown cable biller", status: 400 };
      if (!biller.isActive) return offSale(`${biller.name} is not available right now.`);
      const pkg = biller.packages[0];
      if (!pkg) return { ok: false, error: "Unknown package", status: 400 };
      if (!pkg.isActive) return offSale(`${pkg.name} is not available right now.`);
      const charge = rolePrice(pkg.amount, pkg.resellerPrice, role);
      return {
        ok: true,
        charge,
        fields: {
          smartCardNumber: card,
          customerName: input.customerName,
          packageCode: pkg.code,
          billerId: biller.id,
          meta: { biller: biller.code, packageName: pkg.name },
        },
        execute: async (idem) =>
          vtuRouter.buyCable({
            biller: biller.code,
            smartCard: card,
            packageCode: pkg.code,
            amount: charge,
            idempotencyKey: idem,
            phone: await contactPhone(input.userId),
          }),
      };
    },
  });
}

export async function purchaseExamPin(input: {
  userId: string;
  billerCode: string;
  expectedAmount?: number;
  pin: string;
  quantity?: number;
  idempotencyKey?: string;
}) {
  const qty = input.quantity === undefined ? 1 : Number(input.quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > 5) {
    return {
      ok: false as const,
      error: "Quantity must be a whole number between 1 and 5",
      status: 400,
    };
  }

  return runWalletPurchase({
    userId: input.userId,
    service: "EXAM_PIN",
    pin: input.pin,
    idempotencyKey: input.idempotencyKey,
    expectedAmount: input.expectedAmount,
    prepare: async (role, rules) => {
      const off = serviceOff(rules, "EXAM_PIN");
      if (off) return off;
      const biller = await prisma.biller.findFirst({
        where: { code: input.billerCode.toUpperCase(), category: "EXAM" },
        include: { packages: { orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }], take: 1 } },
      });
      const pkg = biller?.packages[0];
      if (!biller || !pkg) {
        return { ok: false, error: "Unknown exam pin product", status: 400 };
      }
      if (!biller.isActive || !pkg.isActive) {
        return offSale(`${biller.name} pins are not available right now.`);
      }
      const charge = Math.round(rolePrice(pkg.amount, pkg.resellerPrice, role) * 100 * qty) / 100;
      return {
        ok: true,
        charge,
        fields: {
          packageCode: pkg.code,
          billerId: biller.id,
          meta: { biller: biller.code, packageName: pkg.name, quantity: qty },
        },
        execute: async (idem) =>
          vtuRouter.buyExamPin({
            biller: biller.code,
            quantity: qty,
            amount: charge,
            idempotencyKey: idem,
            phone: await contactPhone(input.userId),
          }),
      };
    },
  });
}
