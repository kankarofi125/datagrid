import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requeryVtuOrder } from "@/lib/vtu/router-data";
import { creditWalletInTx, runWalletTransaction } from "@/lib/wallet/service";
import {
  awardPurchaseCommission,
  maybeSignupBonus,
  trackVolumeAndMaybePromote,
} from "@/lib/commissions";
import { CacheKeys, CacheTags, invalidate } from "@/lib/cache";
import { adminChannel, publishRealtime, userChannel } from "@/lib/realtime";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;
const VTU_SERVICES = [
  "DATA",
  "AIRTIME",
  "ELECTRICITY",
  "CABLE",
  "EXAM_PIN",
] as const;

type TrailStep = { at: string; status: string; note?: string };

function timingSafeMatch(expected: string, provided: string): boolean {
  const a = crypto.createHash("sha256").update(expected).digest();
  const b = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(a, b);
}

function appendTrail(
  existing: string | null,
  status: string,
  note?: string
): string {
  let steps: TrailStep[] = [];
  if (existing) {
    try {
      const parsed = JSON.parse(existing);
      if (Array.isArray(parsed)) steps = parsed;
    } catch {
      steps = [];
    }
  }
  steps.push({ at: new Date().toISOString(), status, note });
  return JSON.stringify(steps);
}

function normalizeDigits(v: string | null | undefined): string {
  return String(v ?? "").replace(/\D/g, "");
}

function extractRawObject(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

function extractRawToken(raw: Record<string, unknown>): string | undefined {
  const candidates = [
    raw.token,
    raw.Token,
    raw.purchased_code,
    raw.mainToken,
    raw.meter_token,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return undefined;
}

function rawRecipientMatches(
  raw: Record<string, unknown>,
  txRecipient: string | null
): boolean {
  if (!txRecipient) return false;
  const expected = normalizeDigits(txRecipient);
  if (!expected) return false;
  const candidates = [
    raw.mobile_number,
    raw.phone,
    raw.meter_number,
    raw.smart_card_number,
  ];
  return candidates.some((c) => {
    const digits = normalizeDigits(typeof c === "string" ? c : "");
    return digits.length >= 7 && (digits === expected || digits.endsWith(expected.slice(-10)));
  });
}

function rawConfirmsExplicitFailure(raw: Record<string, unknown>): boolean {
  const statusStr = String(raw.Status ?? raw.status ?? "").trim().toLowerCase();
  return (
    statusStr === "failed" ||
    statusStr === "fail" ||
    statusStr === "reversed" ||
    statusStr === "refunded"
  );
}

function servicePrefix(service: string): string | null {
  switch (service) {
    case "AIRTIME":
      return "topup";
    case "ELECTRICITY":
      return "bill";
    case "CABLE":
      return "cable";
    case "EXAM_PIN":
      return "epin";
    default:
      return null;
  }
}

/**
 * Health/verification probe for AlrahuzData webhook dashboard setup.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    webhook: "alrahuz",
    method: "POST",
  });
}

/**
 * AlrahuzData asynchronous order status webhook.
 * Reachable at https://api.datagrid-ng.com/webhooks/alrahuz
 *
 * Security model (zero-trust financial settlement):
 * 1. Optional shared secret via ALRAHUZ_WEBHOOK_SECRET (`?secret=` or `x-webhook-secret`).
 * 2. Never trusts raw webhook payloads to mark DELIVERED or credit a REFUND.
 * 3. Always performs an authoritative server-side requery against Alrahuz's API
 *    using our server token, and requires atomic DB status transitions before
 *    settling commissions or refunding wallet balance.
 * 4. Responds HTTP 200 to valid JSON notifications per Alrahuz webhook contract.
 */
export async function POST(req: Request) {
  const configuredSecret = process.env.ALRAHUZ_WEBHOOK_SECRET?.trim();
  if (configuredSecret) {
    const url = new URL(req.url);
    const provided =
      req.headers.get("x-webhook-secret")?.trim() ||
      req.headers.get("x-alrahuz-secret")?.trim() ||
      url.searchParams.get("secret")?.trim() ||
      "";
    if (!provided || !timingSafeMatch(configuredSecret, provided)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const rawText = await req.text();
  if (rawText.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = rawText ? JSON.parse(rawText) : {};
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid JSON object" }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const ident = String(body.ident ?? "").trim().slice(0, 128);
  const rawId =
    body.id != null && String(body.id).trim()
      ? String(body.id).trim().slice(0, 64)
      : "";
  const customerRef = String(
    body.customer_ref ?? body.customerRef ?? body.reference ?? ""
  )
    .trim()
    .slice(0, 128);

  if (!ident && !rawId && !customerRef) {
    return NextResponse.json({
      ok: true,
      ignored: true,
      reason: "no-reference",
    });
  }

  const orClauses: Prisma.TransactionWhereInput[] = [];
  if (customerRef) {
    orClauses.push({ idempotencyKey: customerRef }, { orderRef: customerRef });
  }
  const refCandidates = [rawId, ident].filter(Boolean);
  for (const candidate of refCandidates) {
    orClauses.push(
      { providerRef: candidate },
      { providerRef: `topup:${candidate}` },
      { providerRef: `bill:${candidate}` },
      { providerRef: `cable:${candidate}` },
      { providerRef: `epin:${candidate}` }
    );
  }

  const tx = await prisma.transaction.findFirst({
    where: {
      service: { in: [...VTU_SERVICES] },
      OR: orClauses,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!tx) {
    return NextResponse.json({
      ok: true,
      ignored: true,
      reason: "not-found",
    });
  }

  if (
    tx.status === "DELIVERED" ||
    tx.status === "REFUNDED" ||
    tx.status === "FAILED"
  ) {
    return NextResponse.json({
      ok: true,
      duplicate: true,
      orderRef: tx.orderRef,
      status: tx.status,
    });
  }

  // Ensure the transaction was actually routed via Alrahuz (or not explicitly another wholesaler).
  let engineProvider = "";
  if (tx.providerMeta) {
    try {
      const pm = JSON.parse(tx.providerMeta) as Record<string, unknown>;
      engineProvider = String(pm.engineProvider ?? "").trim().toLowerCase();
    } catch {
      engineProvider = "";
    }
  }
  if (engineProvider && engineProvider !== "alrahuz") {
    return NextResponse.json({
      ok: true,
      ignored: true,
      reason: "provider-mismatch",
    });
  }

  // Prefer our own stored providerRef. Only use webhook-supplied id/ident to probe
  // when tx.providerRef was lost during an initial timeout (never for refunds without verification).
  const hasStoredRef = Boolean(tx.providerRef);
  let requeryRef = tx.providerRef || "";
  if (!requeryRef) {
    const fallbackId = rawId || ident;
    const prefix = servicePrefix(tx.service);
    requeryRef = prefix ? `${prefix}:${fallbackId}` : fallbackId;
  }

  if (!requeryRef) {
    return NextResponse.json({
      ok: true,
      ignored: true,
      reason: "missing-requery-ref",
    });
  }

  let verified;
  try {
    verified = await requeryVtuOrder({
      service: tx.service,
      engineProvider: "alrahuz",
      providerRef: requeryRef,
    });
  } catch (e) {
    console.error("[webhooks/alrahuz] requery error for", tx.orderRef, e);
    return NextResponse.json({
      ok: true,
      pending: true,
      orderRef: tx.orderRef,
    });
  }

  const rawObj = extractRawObject(verified.raw);

  if (verified.status === "success") {
    // If tx had no stored providerRef (initial call timed out), require recipient match
    // against Alrahuz's authoritative response before settling.
    const txRecipient =
      tx.meterNumber || tx.smartCardNumber || tx.phone || tx.guestPhone;
    if (!hasStoredRef && !rawRecipientMatches(rawObj, txRecipient)) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "recipient-mismatch",
      });
    }

    const token = !tx.token ? extractRawToken(rawObj) : undefined;
    const claimed = await prisma.transaction.updateMany({
      where: { id: tx.id, status: { in: ["PROCESSING", "PENDING"] } },
      data: {
        status: "DELIVERED",
        deliveredAt: new Date(),
        providerRef: tx.providerRef || requeryRef,
        ...(token ? { token } : {}),
        statusTrail: appendTrail(
          tx.statusTrail,
          "DELIVERED",
          `Alrahuz webhook confirmed (${ident || requeryRef})`
        ),
      },
    });

    if (claimed.count === 1 && tx.userId) {
      const amt = Number(tx.amount);
      await trackVolumeAndMaybePromote({ userId: tx.userId, amount: amt }).catch(
        () => {}
      );
      await awardPurchaseCommission({
        buyerId: tx.userId,
        amount: amt,
        transactionId: tx.id,
      }).catch(() => {});
      await maybeSignupBonus({
        userId: tx.userId,
        transactionId: tx.id,
      }).catch(() => {});

      await prisma.notification
        .create({
          data: {
            userId: tx.userId,
            transactionId: tx.id,
            channel: "IN_APP",
            title: `${tx.service} delivered`,
            body: `Order ${tx.orderRef} confirmed by network provider.`,
          },
        })
        .catch(() => {});

      await invalidate([
        CacheKeys.wallet(tx.userId),
        CacheKeys.notifications(tx.userId),
        CacheKeys.analytics(7),
        CacheKeys.analytics(14),
        CacheKeys.analytics(30),
      ]).catch(() => {});
      await invalidate(
        [CacheTags.wallet(tx.userId), CacheTags.analytics, CacheTags.admin],
        true
      ).catch(() => {});

      await publishRealtime(userChannel(tx.userId), "tx:delivered", {
        orderRef: tx.orderRef,
        service: tx.service,
        amount: amt,
      }).catch(() => {});
      await publishRealtime(adminChannel(), "tx:delivered", {
        orderRef: tx.orderRef,
        service: tx.service,
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      orderRef: tx.orderRef,
      status: "DELIVERED",
    });
  }

  if (verified.status === "failed") {
    // Hard financial safety guard: only auto-refund when we have our own stored providerRef
    // AND Alrahuz explicitly returned a terminal failed status object (never on HTTP 404/5xx).
    if (!hasStoredRef || !rawConfirmsExplicitFailure(rawObj)) {
      return NextResponse.json({
        ok: true,
        pending: true,
        orderRef: tx.orderRef,
        reason: "awaiting-reconcile",
      });
    }

    if (!tx.userId) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const amt = Number(tx.amount);
    const reason = (
      verified.message || "Provider confirmed order failed"
    ).slice(0, 220);

    const didRefund = await runWalletTransaction(
      async (db) => {
        const claimed = await db.transaction.updateMany({
          where: { id: tx.id, status: { in: ["PROCESSING", "PENDING"] } },
          data: {
            status: "REFUNDED",
            failureReason: reason,
            statusTrail: appendTrail(
              tx.statusTrail,
              "REFUNDED",
              `Alrahuz webhook confirmed failure — wallet refunded`
            ),
          },
        });
        if (claimed.count !== 1) return false;
        await creditWalletInTx(db, {
          userId: tx.userId!,
          amount: amt,
          transactionId: tx.id,
          memo: `Alrahuz webhook refund ${tx.orderRef}`,
        });
        return true;
      },
      [tx.userId]
    );

    if (didRefund) {
      await prisma.notification
        .create({
          data: {
            userId: tx.userId,
            transactionId: tx.id,
            channel: "IN_APP",
            title: `${tx.service} refunded`,
            body: `Order ${tx.orderRef} failed at provider — ₦${amt.toLocaleString()} returned to your wallet.`,
          },
        })
        .catch(() => {});

      await invalidate([
        CacheKeys.wallet(tx.userId),
        CacheKeys.notifications(tx.userId),
        CacheKeys.analytics(7),
        CacheKeys.analytics(14),
        CacheKeys.analytics(30),
      ]).catch(() => {});
      await invalidate(
        [CacheTags.wallet(tx.userId), CacheTags.analytics, CacheTags.admin],
        true
      ).catch(() => {});

      await publishRealtime(userChannel(tx.userId), "tx:refunded", {
        orderRef: tx.orderRef,
        service: tx.service,
        amount: amt,
      }).catch(() => {});
      await publishRealtime(adminChannel(), "tx:refunded", {
        orderRef: tx.orderRef,
        service: tx.service,
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      orderRef: tx.orderRef,
      status: didRefund ? "REFUNDED" : "ALREADY_SETTLED",
    });
  }

  return NextResponse.json({
    ok: true,
    pending: true,
    orderRef: tx.orderRef,
    upstream: verified.status,
  });
}
