import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { CacheKeys, CacheTags, invalidate } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { MAX_WALLET_FUND_NGN, parseStrictAmount } from "@/lib/money";
import { makeOrderRef } from "@/lib/order-ref";
import {
  payrantCreditMode,
  verifyPayrantCheckout,
  verifyPayrantWebhookSignature,
} from "@/lib/payments/payrant";
import { getClientIp } from "@/lib/rate-limit";
import { adminChannel, publishRealtime, userChannel } from "@/lib/realtime";
import { creditWalletInTx, runWalletTransaction } from "@/lib/wallet/service";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

/**
 * Persist a sanitized audit trail record for every incoming Payrant webhook
 * so operators can inspect exact delivery headers/fields even after edge log retention expires.
 * Never logs raw tokens, secrets, or full signatures.
 */
async function recordWebhookAudit(opts: {
  req: Request;
  outcome: string;
  sigCheck: string;
  entityId?: string;
  summary: Record<string, unknown>;
}) {
  try {
    const headerKeys = [...opts.req.headers.keys()]
      .filter((k) =>
        /^(x-payrant|payrant|x-webhook|x-signature|signature|content-type|user-agent)/i.test(
          k
        )
      )
      .sort();

    await prisma.auditLog.create({
      data: {
        action: "PAYRANT_WEBHOOK",
        entityType: "Webhook",
        entityId: (opts.entityId || "payrant").slice(0, 100),
        ip: getClientIp(opts.req),
        after: JSON.stringify({
          outcome: opts.outcome,
          sigCheck: opts.sigCheck,
          headers: headerKeys,
          ...opts.summary,
        }).slice(0, 2000),
      },
    });
  } catch (e) {
    console.error("[webhooks/payrant] audit log failed", e);
  }
}

/**
 * Health/verification probe for Payrant Dashboard → Settings → Webhooks setup.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    webhook: "payrant",
    method: "POST",
  });
}

/**
 * Payrant Payment Webhook (Dedicated Virtual Account transfers & Checkout payments).
 * Reachable live at: https://api.datagrid-ng.com/webhooks/payrant
 *
 * Security model:
 * - Authenticates via `?token=` (PAYRANT_WEBHOOK_SECRET) OR `X-Payrant-Signature`
 *   HMAC-SHA256 (hex or base64) against PAYRANT_WEBHOOK_SECRET / PAYRANT_API_KEY.
 * - For checkout transactions without a matching signature/token, falls back ONLY to
 *   authoritative server-side confirmation via `verifyPayrantCheckout()`.
 * - Never credits unauthenticated virtual account transfers.
 * - Uses atomic DB transitions + deterministic idempotency keys to guarantee
 *   exactly-once wallet crediting across Payrant retries.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const reqUrl = new URL(req.url);
  const urlToken =
    reqUrl.searchParams.get("token") ||
    reqUrl.searchParams.get("secret") ||
    null;

  const signatureHeader =
    req.headers.get("x-payrant-signature") ||
    req.headers.get("payrant-signature") ||
    req.headers.get("x-webhook-signature") ||
    req.headers.get("x-signature") ||
    null;

  const sigCheck = verifyPayrantWebhookSignature({
    rawBody: raw,
    signatureHeader,
    urlToken,
  });

  const txObj = asObj(body.transaction ?? body.data ?? body);
  const accountDetails = asObj(
    txObj.account_details ?? txObj.accountDetails ?? body.account_details
  );
  const payerDetails = asObj(
    txObj.payer_details ?? txObj.payerDetails ?? body.payer_details
  );
  const metadata = asObj(txObj.metadata ?? body.metadata);

  const rootStatus = String(body.status ?? txObj.status ?? "")
    .trim()
    .toLowerCase();
  const eventHeader = String(
    req.headers.get("x-payrant-event") ?? body.event ?? txObj.event ?? ""
  )
    .trim()
    .toLowerCase();

  const paymentRef = String(
    txObj.reference ??
      txObj.transaction_reference ??
      txObj.orderNo ??
      txObj.trans_ref ??
      metadata.session_id ??
      ""
  )
    .trim()
    .slice(0, 128);

  const accountRefRaw = String(
    metadata.account_reference ??
      metadata.accountReference ??
      txObj.account_reference ??
      txObj.accountReference ??
      ""
  )
    .trim()
    .slice(0, 128);
  const accountRefClean = accountRefRaw.replace(/^-+/, "");

  const destAccountNumber = String(
    accountDetails.account_number ??
      accountDetails.accountNumber ??
      txObj.account_number ??
      txObj.accountNumber ??
      txObj.virtualAccountNo ??
      txObj.account_no ??
      ""
  )
    .replace(/\D/g, "")
    .trim();

  const destAccountName = String(
    accountDetails.account_name ??
      accountDetails.accountName ??
      txObj.account_name ??
      txObj.virtualAccountName ??
      ""
  ).trim();

  // Only treat as checkout when Payrant explicitly marks it Checkout Transaction or TXN_ ref.
  // Never misclassify Virtual Account transfers that also send X-Payrant-Event: payment.successful.
  const isCheckoutEvent =
    destAccountName.toLowerCase().includes("checkout transaction") ||
    accountRefRaw.startsWith("TXN_");

  const diagSummary = {
    rootKeys: Object.keys(body).slice(0, 12),
    txKeys: Object.keys(txObj).slice(0, 16),
    status: rootStatus || null,
    event: eventHeader || null,
    isCheckoutEvent,
    paymentRef: paymentRef || null,
    accountRef: accountRefRaw || null,
    destAccountNumber: destAccountNumber || null,
    destAccountName: destAccountName || null,
    amount: txObj.amount ?? txObj.orderAmount ?? null,
    netAmount: txObj.net_amount ?? txObj.netAmount ?? null,
    fee: txObj.fee ?? null,
    hasSignatureHeader: Boolean(signatureHeader),
    hasUrlToken: Boolean(urlToken),
  };

  const isAuthenticated =
    sigCheck === "signed-url-token" ||
    sigCheck === "signed-webhook-secret" ||
    sigCheck === "signed-api-key";

  // Reject unverified requests unless we can authoritatively verify a Checkout reference.
  let checkoutVerifiedAmount: number | null = null;
  let checkoutVerifiedFee = 0;

  if (!isAuthenticated) {
    const lookupRef = accountRefRaw || paymentRef;
    if (isCheckoutEvent && lookupRef) {
      try {
        const verified = await verifyPayrantCheckout(lookupRef);
        if (!verified.paid || verified.currencyCode !== "NGN") {
          await recordWebhookAudit({
            req,
            outcome: "IGNORED:checkout-not-paid",
            sigCheck,
            entityId: lookupRef,
            summary: diagSummary,
          });
          return NextResponse.json({
            status: "received",
            ok: true,
            ignored: true,
            reason: "checkout-not-paid",
          });
        }
        const preferred =
          payrantCreditMode() === "gross"
            ? verified.amount
            : (verified.netAmount ?? verified.amount);
        checkoutVerifiedAmount = parseStrictAmount(preferred, {
          min: 1,
          max: MAX_WALLET_FUND_NGN,
        });
        checkoutVerifiedFee = verified.fee;
      } catch (e) {
        console.error(
          "[webhooks/payrant] checkout verify fallback failed",
          e instanceof Error ? e.message : e
        );
        await recordWebhookAudit({
          req,
          outcome: "REJECTED:checkout-verify-error",
          sigCheck,
          entityId: lookupRef,
          summary: diagSummary,
        });
        return NextResponse.json(
          { error: "Invalid webhook signature" },
          { status: 401 }
        );
      }
    } else {
      console.warn(
        "[webhooks/payrant] rejected webhook:",
        sigCheck,
        "destAccount:",
        destAccountNumber || "none",
        "hasSig:",
        Boolean(signatureHeader),
        "hasToken:",
        Boolean(urlToken)
      );
      await recordWebhookAudit({
        req,
        outcome: `REJECTED:${sigCheck}`,
        sigCheck,
        entityId: paymentRef || destAccountNumber || "unsigned",
        summary: diagSummary,
      });
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 401 }
      );
    }
  }

  // Ignore non-success / payout / unrecognized events cleanly with HTTP 200.
  if (
    eventHeader.startsWith("transfer.") ||
    (rootStatus &&
      rootStatus !== "success" &&
      rootStatus !== "successful" &&
      rootStatus !== "completed" &&
      rootStatus !== "true")
  ) {
    await recordWebhookAudit({
      req,
      outcome: `IGNORED:status-${rootStatus || eventHeader}`,
      sigCheck,
      entityId: paymentRef || destAccountNumber || "ignored",
      summary: diagSummary,
    });
    return NextResponse.json({
      status: "received",
      ok: true,
      ignored: true,
    });
  }

  if (!paymentRef && !accountRefRaw && !destAccountNumber) {
    await recordWebhookAudit({
      req,
      outcome: "IGNORED:no-reference",
      sigCheck,
      summary: diagSummary,
    });
    return NextResponse.json({
      status: "received",
      ok: true,
      ignored: true,
      reason: "no-reference",
    });
  }

  const currency = String(txObj.currency ?? "NGN").trim().toUpperCase();
  if (currency && currency !== "NGN") {
    await recordWebhookAudit({
      req,
      outcome: `REJECTED:currency-${currency}`,
      sigCheck,
      entityId: paymentRef || destAccountNumber,
      summary: diagSummary,
    });
    return NextResponse.json(
      { error: "Unsupported currency" },
      { status: 400 }
    );
  }

  const grossAmount = parseStrictAmount(
    txObj.amount ?? txObj.orderAmount ?? txObj.amount_paid,
    {
      min: 1,
      max: MAX_WALLET_FUND_NGN,
    }
  );
  const netAmount = parseStrictAmount(
    txObj.net_amount ?? txObj.netAmount ?? txObj.settled_amount,
    {
      min: 1,
      max: MAX_WALLET_FUND_NGN,
    }
  );
  const rawFee = Number(txObj.fee ?? checkoutVerifiedFee ?? 0);
  const feeAmount =
    Number.isFinite(rawFee) && rawFee >= 0 ? Math.round(rawFee * 100) / 100 : 0;

  const creditAmount =
    checkoutVerifiedAmount ??
    (payrantCreditMode() === "gross"
      ? (grossAmount ?? netAmount)
      : (netAmount ?? grossAmount));

  if (creditAmount === null) {
    await recordWebhookAudit({
      req,
      outcome: "REJECTED:invalid-amount",
      sigCheck,
      entityId: paymentRef || destAccountNumber,
      summary: diagSummary,
    });
    return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
  }

  const primaryRef =
    paymentRef ||
    accountRefRaw ||
    `${destAccountNumber}_${Date.now()}`;
  const deterministicIdem = `pyr_wh:${primaryRef}`;

  // 1. Check if this payment matches an existing PENDING/DELIVERED checkout transaction.
  const refCandidates = [...new Set([paymentRef, accountRefRaw].filter(Boolean))];
  const existingPre = refCandidates.length
    ? await prisma.transaction.findFirst({
        where: {
          fundingProvider: "PAYRANT",
          service: "WALLET_FUND",
          OR: [
            { fundingRef: { in: refCandidates } },
            { idempotencyKey: { in: [...refCandidates, deterministicIdem] } },
          ],
        },
      })
    : null;

  if (existingPre?.status === "DELIVERED") {
    await recordWebhookAudit({
      req,
      outcome: "DUPLICATE",
      sigCheck,
      entityId: existingPre.orderRef,
      summary: diagSummary,
    });
    return NextResponse.json({
      status: "received",
      ok: true,
      duplicate: true,
      orderRef: existingPre.orderRef,
    });
  }

  // 2. Otherwise match the user's dedicated Payrant VirtualAccount by NUBAN or accountReference.
  const vaOr: Prisma.VirtualAccountWhereInput[] = [];
  if (destAccountNumber) {
    vaOr.push({ accountNumber: destAccountNumber });
  }
  if (accountRefRaw) {
    vaOr.push({ providerRef: accountRefRaw });
  }
  if (accountRefClean && accountRefClean !== accountRefRaw) {
    vaOr.push({ providerRef: accountRefClean });
  }

  const va =
    !existingPre && vaOr.length > 0
      ? await prisma.virtualAccount.findFirst({
          where: {
            provider: "PAYRANT",
            isActive: true,
            OR: vaOr,
          },
        })
      : null;

  const userId = existingPre?.userId || va?.userId;
  if (!userId) {
    console.info(
      "[webhooks/payrant] unmatched account:",
      destAccountNumber,
      "ref:",
      accountRefRaw
    );
    await recordWebhookAudit({
      req,
      outcome: "IGNORED:unknown-account",
      sigCheck,
      entityId: destAccountNumber || primaryRef,
      summary: diagSummary,
    });
    return NextResponse.json({
      status: "received",
      ok: true,
      ignored: true,
      reason: "unknown-account",
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, isActive: true },
  });
  if (!user?.isActive) {
    await recordWebhookAudit({
      req,
      outcome: "REJECTED:user-inactive",
      sigCheck,
      entityId: userId,
      summary: diagSummary,
    });
    return NextResponse.json(
      { error: "User not fundable" },
      { status: 400 }
    );
  }

  const payerName = String(
    payerDetails.account_name ?? payerDetails.accountName ?? ""
  )
    .trim()
    .slice(0, 60);
  const payerBank = String(
    payerDetails.bank_name ?? payerDetails.bankName ?? ""
  )
    .trim()
    .slice(0, 60);
  const sessionId = String(metadata.session_id ?? "").trim().slice(0, 80);
  const memo = isCheckoutEvent
    ? "Payrant checkout"
    : payerName
      ? `Payrant transfer · ${payerName}`
      : "Payrant dedicated transfer";

  const metaJson = JSON.stringify({
    gateway: "PAYRANT",
    channel: isCheckoutEvent ? "checkout" : "virtual_account",
    grossAmount: grossAmount ?? creditAmount,
    netAmount: netAmount ?? creditAmount,
    fee: feeAmount,
    accountNumber: destAccountNumber || undefined,
    payerName: payerName || undefined,
    payerBank: payerBank || undefined,
    sessionId: sessionId || undefined,
  });

  let result:
    | { duplicate: true; orderRef?: string }
    | { duplicate: false; orderRef: string; balance: number };

  try {
    result = await runWalletTransaction(
      async (db) => {
        const existing = await db.transaction.findFirst({
          where: {
            fundingProvider: "PAYRANT",
            service: "WALLET_FUND",
            OR: [
              { fundingRef: { in: refCandidates } },
              { idempotencyKey: { in: [...refCandidates, deterministicIdem] } },
            ],
          },
        });

        if (existing) {
          if (existing.status === "DELIVERED") {
            return { duplicate: true as const, orderRef: existing.orderRef };
          }
          const claimed = await db.transaction.updateMany({
            where: {
              id: existing.id,
              status: { in: ["PENDING", "PROCESSING"] },
            },
            data: {
              status: "DELIVERED",
              amount: creditAmount,
              cost: feeAmount,
              fundingRef: primaryRef,
              meta: metaJson,
              deliveredAt: new Date(),
              statusTrail: JSON.stringify([
                {
                  at: new Date().toISOString(),
                  status: "DELIVERED",
                  note: `Payrant ${primaryRef}`,
                },
              ]),
            },
          });
          if (claimed.count !== 1) {
            return { duplicate: true as const, orderRef: existing.orderRef };
          }
          const balance = await creditWalletInTx(db, {
            userId,
            amount: creditAmount,
            transactionId: existing.id,
            memo,
          });
          return {
            duplicate: false as const,
            orderRef: existing.orderRef,
            balance,
          };
        }

        const orderRef = makeOrderRef();
        const created = await db.transaction.create({
          data: {
            userId,
            service: "WALLET_FUND",
            status: "DELIVERED",
            amount: creditAmount,
            cost: feeAmount,
            idempotencyKey: deterministicIdem,
            orderRef,
            fundingProvider: "PAYRANT",
            fundingRef: primaryRef,
            meta: metaJson,
            deliveredAt: new Date(),
            statusTrail: JSON.stringify([
              {
                at: new Date().toISOString(),
                status: "DELIVERED",
                note: `Payrant ${primaryRef}`,
              },
            ]),
          },
        });
        const balance = await creditWalletInTx(db, {
          userId,
          amount: creditAmount,
          transactionId: created.id,
          memo,
        });
        return { duplicate: false as const, orderRef, balance };
      },
      [userId]
    );
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return NextResponse.json({ status: "received", ok: true, duplicate: true });
    }
    console.error("[webhooks/payrant] transaction error", e);
    await recordWebhookAudit({
      req,
      outcome: "ERROR:db-transaction",
      sigCheck,
      entityId: primaryRef,
      summary: diagSummary,
    });
    return NextResponse.json(
      { error: "Could not process webhook" },
      { status: 500 }
    );
  }

  if (result.duplicate) {
    return NextResponse.json({
      status: "received",
      ok: true,
      duplicate: true,
      orderRef: result.orderRef,
    });
  }

  console.info(
    "[webhooks/payrant] credited",
    creditAmount,
    "to user",
    userId,
    "orderRef",
    result.orderRef,
    "via",
    sigCheck
  );

  await recordWebhookAudit({
    req,
    outcome: "CREDITED",
    sigCheck,
    entityId: result.orderRef,
    summary: { ...diagSummary, userId, creditAmount, balanceAfter: result.balance },
  });

  await prisma.notification
    .create({
      data: {
        userId,
        channel: "IN_APP",
        title: "Wallet funded",
        body: `₦${creditAmount.toLocaleString("en-NG")} received via ${isCheckoutEvent ? "Payrant Checkout" : "PalmPay bank transfer"}${payerName ? ` (${payerName})` : ""}.`,
      },
    })
    .catch(() => {});

  await invalidate([
    CacheKeys.wallet(userId),
    CacheKeys.notifications(userId),
    CacheKeys.dashboard(userId),
  ]).catch(() => {});
  await invalidate([CacheTags.wallet(userId), CacheTags.admin], true).catch(
    () => {}
  );

  await publishRealtime(userChannel(userId), "wallet:funded", {
    orderRef: result.orderRef,
    amount: creditAmount,
    balance: result.balance,
    provider: "PAYRANT",
  }).catch(() => {});
  await publishRealtime(adminChannel(), "tx:delivered", {
    orderRef: result.orderRef,
    service: "WALLET_FUND",
  }).catch(() => {});

  try {
    const { emailWalletFunded } = await import("@/lib/email/notify");
    await emailWalletFunded({
      userId,
      amount: creditAmount,
      orderRef: result.orderRef,
      balance: result.balance,
      method: isCheckoutEvent ? "Payrant Checkout" : "Payrant Bank Transfer",
    });
  } catch (e) {
    console.error("[webhooks/payrant] email", e);
  }

  return NextResponse.json({
    status: "received",
    ok: true,
    orderRef: result.orderRef,
  });
}
