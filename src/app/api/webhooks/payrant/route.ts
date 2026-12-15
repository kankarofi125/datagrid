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
 * - Verifies `X-Payrant-Signature` (HMAC-SHA256) against PAYRANT_WEBHOOK_SECRET
 *   (or PAYRANT_API_KEY when no separate webhook secret env var is set).
 * - For checkout transactions without a matching signature, falls back ONLY to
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

  const signatureHeader =
    req.headers.get("x-payrant-signature") ||
    req.headers.get("payrant-signature") ||
    null;

  const sigCheck = verifyPayrantWebhookSignature({
    rawBody: raw,
    signatureHeader,
  });

  const txObj = asObj(body.transaction ?? body.data ?? body);
  const accountDetails = asObj(txObj.account_details);
  const payerDetails = asObj(txObj.payer_details);
  const metadata = asObj(txObj.metadata);

  const rootStatus = String(body.status ?? txObj.status ?? "")
    .trim()
    .toLowerCase();
  const eventHeader = String(
    req.headers.get("x-payrant-event") ?? body.event ?? ""
  )
    .trim()
    .toLowerCase();

  const paymentRef = String(txObj.reference ?? "").trim().slice(0, 128);
  const accountRefRaw = String(
    metadata.account_reference ?? txObj.account_reference ?? ""
  )
    .trim()
    .slice(0, 128);
  const accountRefClean = accountRefRaw.replace(/^-+/, "");
  const destAccountNumber = String(
    accountDetails.account_number ?? txObj.account_number ?? ""
  )
    .replace(/\D/g, "")
    .trim();
  const destAccountName = String(
    accountDetails.account_name ?? txObj.account_name ?? ""
  ).trim();

  const isCheckoutEvent =
    destAccountName.toLowerCase().includes("checkout transaction") ||
    eventHeader === "payment.successful" ||
    accountRefRaw.startsWith("TXN_");

  // Reject unverified requests unless we can authoritatively verify a Checkout reference.
  let checkoutVerifiedAmount: number | null = null;
  let checkoutVerifiedFee = 0;

  if (sigCheck !== "signed-webhook-secret" && sigCheck !== "signed-api-key") {
    const lookupRef = accountRefRaw || paymentRef;
    if (isCheckoutEvent && lookupRef) {
      try {
        const verified = await verifyPayrantCheckout(lookupRef);
        if (!verified.paid || verified.currencyCode !== "NGN") {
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
        return NextResponse.json(
          { error: "Invalid webhook signature" },
          { status: 401 }
        );
      }
    } else {
      console.warn(
        "[webhooks/payrant] rejected webhook (",
        sigCheck,
        ") — set PAYRANT_WEBHOOK_SECRET if Payrant uses a separate signing secret"
      );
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
      rootStatus !== "completed")
  ) {
    return NextResponse.json({
      status: "received",
      ok: true,
      ignored: true,
    });
  }

  if (!paymentRef && !accountRefRaw) {
    return NextResponse.json({
      status: "received",
      ok: true,
      ignored: true,
      reason: "no-reference",
    });
  }

  const currency = String(txObj.currency ?? "NGN").trim().toUpperCase();
  if (currency && currency !== "NGN") {
    return NextResponse.json(
      { error: "Unsupported currency" },
      { status: 400 }
    );
  }

  const grossAmount = parseStrictAmount(txObj.amount, {
    min: 1,
    max: MAX_WALLET_FUND_NGN,
  });
  const netAmount = parseStrictAmount(txObj.net_amount, {
    min: 1,
    max: MAX_WALLET_FUND_NGN,
  });
  const rawFee = Number(txObj.fee ?? checkoutVerifiedFee ?? 0);
  const feeAmount =
    Number.isFinite(rawFee) && rawFee >= 0 ? Math.round(rawFee * 100) / 100 : 0;

  const creditAmount =
    checkoutVerifiedAmount ??
    (payrantCreditMode() === "gross"
      ? (grossAmount ?? netAmount)
      : (netAmount ?? grossAmount));

  if (creditAmount === null) {
    return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
  }

  const primaryRef = paymentRef || accountRefRaw;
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
    return NextResponse.json(
      { error: "User not fundable" },
      { status: 400 }
    );
  }

  const payerName = String(payerDetails.account_name ?? "").trim().slice(0, 60);
  const payerBank = String(payerDetails.bank_name ?? "").trim().slice(0, 60);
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
