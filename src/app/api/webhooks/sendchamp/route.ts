import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

function safeSecretEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb);
}

function maskPhone(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 4) return "••••";
  return `••••${digits.slice(-4)}`;
}

/**
 * Sendchamp delivery webhook (optional).
 * Requires SENDCHAMP_WEBHOOK_SECRET (header `x-sendchamp-secret` or query `?secret=`)
 * in production to prevent unauthenticated log flooding / injection.
 */
export async function POST(request: Request) {
  const secret = process.env.SENDCHAMP_WEBHOOK_SECRET?.trim();
  if (secret) {
    const url = new URL(request.url);
    const provided =
      request.headers.get("x-sendchamp-secret") ||
      url.searchParams.get("secret") ||
      "";
    if (!safeSecretEqual(provided, secret)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  }

  let payload: unknown = null;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const p = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  console.info("[webhooks/sendchamp]", {
    service: typeof p.service === "string" ? p.service.slice(0, 32) : undefined,
    status: typeof p.status === "string" ? p.status.slice(0, 32) : undefined,
    phone: maskPhone(p.phone_number),
    reference: typeof p.reference === "string" ? p.reference.slice(0, 64) : undefined,
  });

  return NextResponse.json({ ok: true }, { status: 200 });
}

export async function GET() {
  return NextResponse.json({ ok: true, service: "sendchamp-webhook" });
}
