import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { isOrderRunning, makeIdempotencyKey, makeOrderRef } from "@/lib/order-ref";
import {
  creditWalletInTx,
  debitWallet,
  getWalletBalance,
  runWalletTransaction,
  WalletError,
} from "@/lib/wallet/service";
import {
  awardPurchaseCommission,
  isAgentRole,
  maybeSignupBonus,
  trackVolumeAndMaybePromote,
} from "@/lib/commissions";
import { CacheKeys, CacheTags, invalidate } from "@/lib/cache";
import { adminChannel, publishRealtime, userChannel } from "@/lib/realtime";
import {
  getIdentityService,
  isIdentityServiceCode,
  validateIdentityInput,
} from "@/lib/identity/catalog";
import {
  executePremblyVerification,
  isPremblyConfigured,
  type IdentityVerificationResult,
} from "@/lib/identity/prembly";
import { decryptIdentityRecord, encryptIdentityRecord } from "@/lib/identity/vault-crypto";
import { openOrder } from "@/lib/orders/settle";
import { offSale, priceRose, readPricingRules, serviceOff } from "@/lib/pricing/quote";
import { ORDER_ENDED } from "@/lib/receipt-text";

type TrailStep = { at: string; status: string; note?: string };

function step(status: string, note?: string): TrailStep {
  return { at: new Date().toISOString(), status, note };
}

/** The result again, for a page that lost the answer on the way. Only verified ones are kept. */
async function savedResult(order: {
  orderRef: string;
  amount: Prisma.Decimal;
  deliveredAt: Date | null;
}) {
  const saved = await prisma.identityRetrieval.findUnique({ where: { orderRef: order.orderRef } });
  const record =
    saved &&
    decryptIdentityRecord<IdentityVerificationResult["record"]>(saved.encryptedPayload);
  if (!saved || !record) return null;
  return {
    ok: true as const,
    transaction: {
      orderRef: order.orderRef,
      amount: Number(order.amount),
      deliveredAt: order.deliveredAt,
      maskedIdentifier: saved.maskedIdentifier,
    },
    verification: {
      serviceCode: saved.serviceCode,
      serviceName: saved.serviceName,
      sandboxMode: saved.sandboxMode,
      verified: saved.verified,
      reference: saved.reference,
      supportsPremiumSlip: saved.supportsPremium,
      subjectName: saved.subjectName,
      savedToVault: true,
      record,
    },
  };
}

export async function purchaseIdentityVerification(input: {
  userId: string;
  serviceCode: string;
  identifier: string;
  companyType?: string;
  consent: boolean;
  /** The price the customer saw and agreed to. */
  expectedAmount?: number;
  pin: string;
  idempotencyKey?: string;
}) {
  if (!isPremblyConfigured()) {
    return {
      ok: false as const,
      error: "Identity verification is currently unavailable.",
      status: 503,
    };
  }

  if (input.consent !== true) {
    return {
      ok: false as const,
      error: "Confirm data-subject authorization before running a verification.",
      status: 400,
    };
  }

  const rawCode = String(input.serviceCode || "").trim().toUpperCase();
  if (!isIdentityServiceCode(rawCode)) {
    return {
      ok: false as const,
      error: "Select a valid identity verification service",
      status: 400,
    };
  }

  const service = await getIdentityService(rawCode);
  if (!service) {
    return {
      ok: false as const,
      error: "Select a valid identity verification service",
      status: 400,
    };
  }

  const validated = validateIdentityInput(
    service.code,
    input.identifier,
    input.companyType
  );
  if (!validated.ok) {
    return { ok: false as const, error: validated.error, status: 400 };
  }

  const user = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!user) {
    return { ok: false as const, error: "User not found", status: 404 };
  }
  if (!user.isActive) {
    return { ok: false as const, error: "Account suspended", status: 403 };
  }

  const pinCheck = await verifyTransactionPinWithLockout(
    user.id,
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

  const rawIdem =
    (input.idempotencyKey || "").trim().slice(0, 80) || makeIdempotencyKey("idv");
  const idempotencyKey = rawIdem.startsWith(`${user.id}:`)
    ? rawIdem
    : `${user.id}:${rawIdem}`;

  const existing = await prisma.transaction.findFirst({
    where: { idempotencyKey, userId: user.id },
  });
  if (existing) {
    if (isOrderRunning(existing)) {
      return {
        ok: false as const,
        error: "This check is still running.",
        status: 409,
        code: "RUNNING",
      };
    }
    const delivered = existing.status === "DELIVERED";
    const again = delivered ? await savedResult(existing) : null;
    if (again) return again;
    return {
      ok: false as const,
      error: delivered
        ? "This check already went through. Open the order in Activity."
        : existing.failureReason || "Previous attempt failed. Start a new lookup.",
      status: 409,
      code: "IDEMPOTENCY_FAILED",
    };
  }

  const off = serviceOff(await readPricingRules(), "IDENTITY");
  if (off) return off;
  if (!service.isActive) return offSale(`${service.name} is not available right now.`);
  const amount = isAgentRole(user.role)
    ? service.resellerPrice
    : service.retailPrice;
  const rise = priceRose(amount, input.expectedAmount);
  if (rise) return rise;
  const orderRef = makeOrderRef();
  const steps: TrailStep[] = [
    step("PENDING", `${service.shortName} · ${validated.masked}`),
  ];

  // Ensure PREMBLY provider record exists for clean attribution and ProviderLog telemetry
  const premblyProvider = await prisma.provider.upsert({
    where: { code: "PREMBLY" },
    update: {},
    create: {
      code: "PREMBLY",
      name: "Prembly Identity",
      role: "PRIMARY",
      priority: 20,
      isActive: true,
    },
  });

  // Never store raw unmasked NIN/BVN or portraits in Transaction rows (NDPA minimization)
  let tx;
  try {
    tx = await prisma.transaction.create({
      data: {
        userId: user.id,
        service: "IDENTITY",
        status: "PROCESSING",
        amount,
        packageCode: service.code,
        providerId: premblyProvider.id,
        idempotencyKey,
        orderRef,
        meta: JSON.stringify({
          planName: service.name,
          serviceCode: service.code,
          maskedIdentifier: validated.masked,
          consentAt: new Date().toISOString(),
        }),
        statusTrail: JSON.stringify(steps),
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return {
        ok: false as const,
        error: "Duplicate verification request — please try again.",
        status: 409,
      };
    }
    throw err;
  }

  let balanceAfter = 0;
  try {
    balanceAfter = await debitWallet({
      userId: user.id,
      amount,
      transactionId: tx.id,
      memo: `${service.shortName} · ${validated.masked}`,
    });
    steps.push(step("PROCESSING", "Wallet debited · querying official registry"));
    await prisma.transaction.update({
      where: { id: tx.id },
      data: { statusTrail: JSON.stringify(steps) },
    });
  } catch (e) {
    await prisma.transaction.update({
      where: { id: tx.id },
      data: {
        status: "FAILED",
        failureReason: e instanceof Error ? e.message : "Wallet debit failed",
      },
    });
    if (e instanceof WalletError) {
      return {
        ok: false as const,
        error: e.message,
        status: e.code === "INSUFFICIENT" ? 402 : 400,
        code: e.code,
      };
    }
    return { ok: false as const, error: "Wallet debit failed", status: 500 };
  }

  // Execute live/sandbox Prembly check
  const result: IdentityVerificationResult = await executePremblyVerification({
    serviceCode: service.code,
    identifier: validated.identifier,
    companyType: validated.companyType,
    metadata: {
      order_ref: orderRef,
      service_code: service.code,
    },
  });

  await prisma.providerLog
    .create({
      data: {
        providerId: premblyProvider.id,
        transactionId: tx.id,
        action: `PREMBLY_${service.code}`,
        success: result.verified,
        latencyMs: result.latencyMs,
        error: result.verified ? null : `${result.responseCode}: ${result.message}`,
      },
    })
    .catch(() => {});

  // Refund guardrail:
  // Only refund when Prembly did NOT charge our organisation wallet (`wasCharged === false`).
  // If `wasCharged === true` (e.g. live "01 Record Not Found" or "07 Watchlisted BVN"),
  // the upstream query cost was incurred, so the lookup fee stands.
  if (!result.verified && !result.wasCharged) {
    steps.push(step("REFUNDED", result.message));
    const refundedBalance = await runWalletTransaction(
      async (db) => {
        const claimed = await db.transaction.updateMany({
          where: { id: tx.id, status: "PROCESSING" },
          data: {
            status: "REFUNDED",
            providerRef: result.reference,
            failureReason: result.message,
            statusTrail: JSON.stringify(steps),
            providerMeta: JSON.stringify({
              engineProvider: "prembly",
              mode: result.sandboxMode ? "SANDBOX" : "LIVE",
              responseCode: result.responseCode,
              wasCharged: false,
            }),
          },
        });
        if (claimed.count !== 1) return balanceAfter;
        return creditWalletInTx(db, {
          userId: user.id,
          amount,
          transactionId: tx.id,
          memo: `Auto-refund: ${service.shortName}`,
        });
      },
      [user.id]
    );

    await invalidate(
      [CacheTags.wallet(user.id), CacheTags.admin],
      true
    ).catch(() => {});

    return {
      ok: false as const,
      error: result.message,
      status: 502,
      code: "PROVIDER_FAILED",
      balance: refundedBalance,
      refunded: true,
    };
  }

  // Verified OR billable registry negative result (wasCharged === true)
  const outcome = result.verified ? "VERIFIED" : "NOT_FOUND";
  steps.push(
    step(
      "DELIVERED",
      result.verified
        ? `Verified (${result.sandboxMode ? "Sandbox" : "Registry"})`
        : `Registry returned ${result.responseCode} (lookup billed)`
    )
  );

  const [delivered] = await prisma.transaction.updateManyAndReturn({
    where: openOrder(tx.id),
    data: {
      status: "DELIVERED",
      providerRef: result.reference,
      customerName: result.subjectName,
      cost: result.costNgn,
      deliveredAt: new Date(),
      statusTrail: JSON.stringify(steps),
      meta: JSON.stringify({
        planName: service.name,
        serviceCode: service.code,
        maskedIdentifier: validated.masked,
        outcome,
        sandboxMode: result.sandboxMode,
        consentAt: new Date().toISOString(),
      }),
      providerMeta: JSON.stringify({
        engineProvider: "prembly",
        mode: result.sandboxMode ? "SANDBOX" : "LIVE",
        responseCode: result.responseCode,
        verificationId: result.verificationId,
        wasCharged: result.wasCharged,
        currency: result.currency,
      }),
    },
  });
  if (!delivered) {
    // It took so long that it was taken for cut off, and the money has gone back.
    return {
      ok: false as const,
      error: ORDER_ENDED.interrupted,
      status: 502,
      code: "PROVIDER_FAILED",
      balance: await getWalletBalance(user.id),
      refunded: true,
    };
  }

  // Save verified slip in the user's encrypted Retrieval Vault so they can reprint,
  // download PDF/PNG, or share again anytime without paying twice.
  // Never unique on (userId, serviceCode, identifier) — re-verifying the same number
  // is always permitted without duplicate rejection.
  let savedToVault = false;
  if (result.verified) {
    try {
      await prisma.identityRetrieval.upsert({
        where: { orderRef: delivered.orderRef },
        update: {},
        create: {
          userId: user.id,
          orderRef: delivered.orderRef,
          serviceCode: result.serviceCode,
          serviceName: result.serviceName,
          maskedIdentifier: validated.masked,
          subjectName: result.subjectName,
          reference: result.reference,
          verified: true,
          sandboxMode: result.sandboxMode,
          supportsPremium: service.supportsPremiumSlip,
          amountPaid: amount,
          encryptedPayload: encryptIdentityRecord(result.record),
        },
      });
      savedToVault = true;
    } catch {
      /* non-fatal: user still receives the live verified slip */
    }
  }

  await trackVolumeAndMaybePromote({ userId: user.id, amount });
  await awardPurchaseCommission({
    buyerId: user.id,
    amount,
    transactionId: delivered.id,
    cost: delivered.cost != null ? Number(delivered.cost) : null,
  });
  await maybeSignupBonus({ userId: user.id, transactionId: delivered.id });

  await prisma.notification
    .create({
      data: {
        userId: user.id,
        transactionId: delivered.id,
        channel: "IN_APP",
        title: result.verified
          ? `${service.shortName} verified`
          : `${service.shortName} completed`,
        body: `${service.name} (${validated.masked}) · ${orderRef}`,
      },
    })
    .catch(() => {});

  try {
    await invalidate([
      CacheKeys.wallet(user.id),
      CacheKeys.analytics(7),
      CacheKeys.analytics(30),
    ]);
    await invalidate(
      [CacheTags.wallet(user.id), CacheTags.analytics, CacheTags.admin],
      true
    );
    await publishRealtime(userChannel(user.id), "tx:delivered", {
      orderRef,
      service: "IDENTITY",
    });
    await publishRealtime(adminChannel(), "tx:delivered", { orderRef });
  } catch {
    /* non-fatal */
  }

  return {
    ok: true as const,
    balance: balanceAfter,
    transaction: {
      id: delivered.id,
      orderRef: delivered.orderRef,
      status: delivered.status,
      service: delivered.service,
      amount: Number(delivered.amount),
      packageCode: delivered.packageCode,
      customerName: delivered.customerName,
      deliveredAt: delivered.deliveredAt,
      maskedIdentifier: validated.masked,
      statusTrail: steps,
    },
    verification: {
      serviceCode: result.serviceCode,
      serviceName: result.serviceName,
      sandboxMode: result.sandboxMode,
      verified: result.verified,
      responseCode: result.responseCode,
      message: result.message,
      reference: result.reference,
      supportsPremiumSlip: service.supportsPremiumSlip,
      subjectName: result.subjectName,
      savedToVault,
      record: result.record,
    },
  };
}
