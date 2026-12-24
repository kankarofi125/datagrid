import crypto from "crypto";
import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { afterResponse } from "@/lib/after-response";
import { OPEN, ORDER_SERVICES } from "@/lib/orders/settle";
import { checkOrder } from "@/lib/orders/watch";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BODY_BYTES = 64 * 1024;

function timingSafeMatch(expected: string, provided: string): boolean {
  const a = crypto.createHash("sha256").update(expected).digest();
  const b = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(a, b);
}

/** Also true when the purchase was cut off before it was saved who the order went to. */
function sentToAlrahuz(providerMeta: string | null): boolean {
  try {
    const { engineProvider } = JSON.parse(providerMeta ?? "{}") as { engineProvider?: string };
    return !engineProvider || engineProvider === "alrahuz";
  } catch {
    return true;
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
 * 2. Never trusts the notification itself. It only says which order to ask Alrahuz about,
 *    with our own token (`checkOrder`), and the answer decides.
 * 3. Responds HTTP 200 to valid JSON notifications per Alrahuz webhook contract.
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

  // Alrahuz numbers each kind of order separately, so one id can fit more than one of ours.
  const waiting = await prisma.transaction.findMany({
    where: {
      status: { in: OPEN },
      service: { in: ORDER_SERVICES },
      OR: orClauses,
    },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { id: true, orderRef: true, providerMeta: true },
  });
  const ours = waiting.filter(({ providerMeta }) => sentToAlrahuz(providerMeta));
  if (ours.length === 0) {
    return NextResponse.json({ ok: true, ignored: true, reason: "nothing-waiting" });
  }

  const check = () =>
    Promise.all(ours.map(({ id }) => checkOrder(id, { force: true, hint: rawId || ident })));
  if (!afterResponse(check)) await check();
  return NextResponse.json({ ok: true, orders: ours.map(({ orderRef }) => orderRef) });
}
