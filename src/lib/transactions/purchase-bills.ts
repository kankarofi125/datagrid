import { Prisma, type TxService } from "@prisma/client";
import { prisma } from "@/lib/db";
import { makeIdempotencyKey, makeOrderRef } from "@/lib/order-ref";
import { toLocalPhone } from "@/lib/phone";
import { parseStrictAmount } from "@/lib/money";
import {
  creditWalletInTx,
  debitWallet,
  runWalletTransaction,
  WalletError,
} from "@/lib/wallet/service";
import { vtuRouter } from "@/lib/vtu/router";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import {
  awardPurchaseCommission,
  isAgentRole,
  maybeSignupBonus,
  trackVolumeAndMaybePromote,
} from "@/lib/commissions";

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

async function runWalletPurchase(opts: {
  userId: string;
  service: TxService;
  amount: number;
  pin: string;
  idempotencyKey?: string;
  fields: {
    phone?: string | null;
    meterNumber?: string | null;
    smartCardNumber?: string | null;
    customerName?: string | null;
    packageCode?: string | null;
    billerId?: string | null;
    meta?: Record<string, unknown>;
  };
  execute: (idempotencyKey: string) => Promise<{
    success: boolean;
    ambiguous?: boolean;
    retryable?: boolean;
    providerCode: string;
    providerRef?: string;
    token?: string;
    pin?: string;
    error?: string;
    customerName?: string;
    costNgn?: number;
    raw?: unknown;
  }>;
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

  const amount = parseStrictAmount(opts.amount, { min: 50, max: 500_000 });
  if (amount === null) {
    return { ok: false as const, error: "Invalid amount", status: 400 };
  }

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
        phone: opts.fields.phone || null,
        meterNumber: opts.fields.meterNumber || null,
        smartCardNumber: opts.fields.smartCardNumber || null,
        customerName: opts.fields.customerName || null,
        packageCode: opts.fields.packageCode || null,
        billerId: opts.fields.billerId || null,
        idempotencyKey,
        orderRef,
        isGuest: false,
        statusTrail: trail(steps),
        meta: opts.fields.meta ? JSON.stringify(opts.fields.meta) : null,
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
  await prisma.transaction.update({
    where: { id: tx.id },
    data: { status: "PROCESSING", statusTrail: trail(steps) },
  });

  let result;
  try {
    result = await opts.execute(idempotencyKey);
  } catch (e) {
    result = {
      success: false,
      ambiguous: true,
      retryable: false,
      error: e instanceof Error ? e.message : "Provider call interrupted",
      providerCode: "ROUTER_DATA",
    };
  }

  const provider = await prisma.provider.findUnique({
    where: { code: result.providerCode },
  });
  const providerMeta = result.raw ? JSON.stringify(result.raw) : null;

  // Ambiguous / pending provider outcome: keep in PROCESSING for reconciliation (no auto-refund).
  if (!result.success && (result.ambiguous || result.retryable === false)) {
    steps.push(step("PROCESSING", "Awaiting provider confirmation"));
    const pendingTx = await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        status: "PROCESSING",
        providerId: provider?.id,
        providerRef: result.providerRef || null,
        providerMeta,
        failureReason: result.error || null,
        statusTrail: trail(steps),
      },
    });
    return {
      ok: true as const,
      pending: true,
      transaction: serializeTx(pendingTx),
      balance: balanceAfter,
    };
  }

  // Definitive failure — atomically transition PROCESSING → REFUNDED and credit wallet.
  if (!result.success) {
    steps.push(step("FAILED", sanitizeCustomerError(result.error)));
    const { refundBal, failed } = await runWalletTransaction(
      async (db) => {
        const claimed = await db.transaction.updateMany({
          where: { id: tx.id, status: "PROCESSING" },
          data: {
            status: "REFUNDED",
            failureReason: sanitizeCustomerError(result.error),
            providerId: provider?.id,
            providerRef: result.providerRef || null,
            providerMeta,
          },
        });
        if (claimed.count !== 1) {
          const current = await db.transaction.findUnique({ where: { id: tx.id } });
          return { refundBal: balanceAfter, failed: current || tx };
        }
        const nextBal = await creditWalletInTx(db, {
          userId: opts.userId,
          amount,
          transactionId: tx.id,
          memo: `Refund ${orderRef}`,
        });
        steps.push(step("REFUNDED", `Auto-refund · ₦${nextBal}`));
        const updated = await db.transaction.update({
          where: { id: tx.id },
          data: { statusTrail: trail(steps) },
        });
        return { refundBal: nextBal, failed: updated };
      },
      [opts.userId]
    );
    return {
      ok: false as const,
      error: sanitizeCustomerError(result.error),
      status: 502,
      code: "PROVIDER_FAILED",
      transaction: serializeTx(failed),
      balance: refundBal,
    };
  }

  const deliveredToken = result.token || result.pin || null;
  steps.push(step("DELIVERED", result.providerRef || result.providerCode));
  const delivered = await prisma.transaction.update({
    where: { id: tx.id },
    data: {
      status: "DELIVERED",
      providerId: provider?.id,
      providerRef: result.providerRef,
      providerMeta,
      token: deliveredToken,
      customerName: result.customerName || opts.fields.customerName,
      deliveredAt: new Date(),
      statusTrail: trail(steps),
      cost: result.costNgn ?? null,
    },
  });

  await trackVolumeAndMaybePromote({ userId: opts.userId, amount });
  await awardPurchaseCommission({
    buyerId: opts.userId,
    amount,
    transactionId: delivered.id,
    cost: delivered.cost != null ? Number(delivered.cost) : null,
  });
  await maybeSignupBonus({ userId: opts.userId, transactionId: delivered.id });

  await prisma.notification.create({
    data: {
      userId: opts.userId,
      transactionId: delivered.id,
      channel: "IN_APP",
      title: `${opts.service} delivered`,
      body: `${orderRef} · ₦${amount.toLocaleString("en-NG")}`,
    },
  });

  try {
    const { emailPurchaseDelivered } = await import("@/lib/email/notify");
    await emailPurchaseDelivered({
      userId: opts.userId,
      amount,
      orderRef,
      service: opts.service,
      phone:
        opts.fields.phone ||
        opts.fields.meterNumber ||
        opts.fields.smartCardNumber,
      planName: opts.fields.packageCode,
      token: deliveredToken,
      customerName: result.customerName || opts.fields.customerName,
    });
  } catch (e) {
    console.error("[purchase-bills] email notify", e);
  }

  try {
    const { invalidate, CacheKeys, CacheTags } = await import("@/lib/cache");
    const { publishRealtime, userChannel, adminChannel } = await import(
      "@/lib/realtime"
    );
    await invalidate([
      CacheKeys.wallet(opts.userId),
      CacheKeys.notifications(opts.userId),
      CacheKeys.analytics(7),
      CacheKeys.analytics(14),
      CacheKeys.analytics(30),
    ]);
    await invalidate(
      [
        CacheTags.wallet(opts.userId),
        CacheTags.analytics,
        CacheTags.admin,
      ],
      true
    );
    await publishRealtime(userChannel(opts.userId), "tx:delivered", {
      orderRef,
      service: opts.service,
    });
    await publishRealtime(adminChannel(), "tx:delivered", { orderRef });
  } catch {
    /* non-fatal */
  }

  return {
    ok: true as const,
    transaction: serializeTx(delivered),
    balance: balanceAfter,
  };
}

export async function purchaseElectricity(input: {
  userId: string;
  billerCode: string;
  meter: string;
  meterType?: "prepaid" | "postpaid";
  amount: number;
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
  const amount = parseStrictAmount(input.amount, { min: 500, max: 200_000 });
  if (amount === null) {
    return {
      ok: false as const,
      error: "Electricity amount must be ₦500 – ₦200,000",
      status: 400,
    };
  }

  const biller = await prisma.biller.findFirst({
    where: {
      code: input.billerCode.toUpperCase(),
      category: "ELECTRICITY",
      isActive: true,
    },
  });
  if (!biller) return { ok: false as const, error: "Unknown DisCo", status: 400 };

  return runWalletPurchase({
    userId: input.userId,
    service: "ELECTRICITY",
    amount,
    pin: input.pin,
    idempotencyKey: input.idempotencyKey,
    fields: {
      meterNumber: meter,
      customerName: input.customerName,
      billerId: biller.id,
      meta: { disco: biller.code, discoName: biller.name, meterType },
    },
    execute: async (idem) =>
      vtuRouter.buyToken({
        disco: biller.code,
        meter,
        meterType,
        amount,
        idempotencyKey: idem,
        phone: await contactPhone(input.userId),
      }),
  });
}

export async function purchaseCable(input: {
  userId: string;
  billerCode: string;
  smartCard: string;
  packageCode: string;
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

  const [biller, user] = await Promise.all([
    prisma.biller.findFirst({
      where: {
        code: input.billerCode.toUpperCase(),
        category: "CABLE",
        isActive: true,
      },
      include: { packages: { where: { isActive: true } } },
    }),
    prisma.user.findUnique({
      where: { id: input.userId },
      select: { role: true },
    }),
  ]);
  if (!biller) return { ok: false as const, error: "Unknown cable biller", status: 400 };

  const pkg = biller.packages.find((p) => p.code === input.packageCode);
  if (!pkg) return { ok: false as const, error: "Unknown package", status: 400 };

  const useReseller =
    user &&
    isAgentRole(user.role) &&
    pkg.resellerPrice != null &&
    Number(pkg.resellerPrice) > 0;
  const amount = useReseller ? Number(pkg.resellerPrice) : Number(pkg.amount);

  return runWalletPurchase({
    userId: input.userId,
    service: "CABLE",
    amount,
    pin: input.pin,
    idempotencyKey: input.idempotencyKey,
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
        amount,
        idempotencyKey: idem,
        phone: await contactPhone(input.userId),
      }),
  });
}

export async function purchaseExamPin(input: {
  userId: string;
  billerCode: string;
  pin: string;
  quantity?: number;
  idempotencyKey?: string;
}) {
  const rawQty = input.quantity === undefined ? 1 : Number(input.quantity);
  if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 5) {
    return {
      ok: false as const,
      error: "Quantity must be a whole number between 1 and 5",
      status: 400,
    };
  }
  const qty = rawQty;

  const [biller, user] = await Promise.all([
    prisma.biller.findFirst({
      where: {
        code: input.billerCode.toUpperCase(),
        category: "EXAM",
        isActive: true,
      },
      include: { packages: { where: { isActive: true }, take: 1 } },
    }),
    prisma.user.findUnique({
      where: { id: input.userId },
      select: { role: true },
    }),
  ]);
  if (!biller || !biller.packages[0]) {
    return { ok: false as const, error: "Unknown exam pin product", status: 400 };
  }
  const pkg = biller.packages[0];
  const useReseller =
    user &&
    isAgentRole(user.role) &&
    pkg.resellerPrice != null &&
    Number(pkg.resellerPrice) > 0;
  const unitPrice = useReseller ? Number(pkg.resellerPrice) : Number(pkg.amount);
  const amount = unitPrice * qty;

  return runWalletPurchase({
    userId: input.userId,
    service: "EXAM_PIN",
    amount,
    pin: input.pin,
    idempotencyKey: input.idempotencyKey,
    fields: {
      packageCode: pkg.code,
      billerId: biller.id,
      meta: { biller: biller.code, packageName: pkg.name, quantity: qty },
    },
    execute: async (idem) =>
      vtuRouter.buyExamPin({
        biller: biller.code,
        quantity: qty,
        amount,
        idempotencyKey: idem,
        phone: await contactPhone(input.userId),
      }),
  });
}
