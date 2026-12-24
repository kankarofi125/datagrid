import { adminGate } from "@/lib/admin";
import { isSameOriginRequest } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { pricingPage, setOnSale } from "@/lib/pricing/admin";
import { getClientIp } from "@/lib/rate-limit";

/** Body: `{ id, on }`. Takes effect at once, for any admin. */
export async function POST(req: Request) {
  if (!isSameOriginRequest(req, { allowTrustedCustomerSubdomains: false })) {
    return privateJson({ error: "Forbidden" }, { status: 403 });
  }
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  if (typeof body.id !== "string" || typeof body.on !== "boolean") {
    return privateJson({ error: "Choose what to switch." }, { status: 400 });
  }
  const found = await setOnSale(await pricingPage(session.role), body.id, body.on, {
    userId: session.userId,
    ip: getClientIp(req),
  });
  if (!found) return privateJson({ error: "This is no longer listed." }, { status: 404 });
  return privateJson(await pricingPage(session.role));
}
