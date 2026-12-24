import { adminGate } from "@/lib/admin";
import { isSameOriginRequest } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { parseChanges, pricingPage, savePrices } from "@/lib/pricing/admin";
import { getClientIp } from "@/lib/rate-limit";

export async function GET() {
  const { session, error } = await adminGate();
  if (error) return error;
  return privateJson(await pricingPage(session.role));
}

/** Body: `{ changes: [{ id, customer, reseller, was: { customer, reseller } }], confirmed? }` */
export async function PATCH(req: Request) {
  if (!isSameOriginRequest(req, { allowTrustedCustomerSubdomains: false })) {
    return privateJson({ error: "Forbidden" }, { status: 403 });
  }
  const { session, error } = await adminGate();
  if (error) return error;
  if (session.role !== "SUPER_ADMIN") {
    return privateJson({ error: "Only a super admin can change prices." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const changes = parseChanges(body.changes);
  if (!changes) return privateJson({ error: "Enter each price in naira." }, { status: 400 });

  const result = await savePrices(
    await pricingPage(session.role),
    changes,
    body.confirmed === true,
    { userId: session.userId, ip: getClientIp(req) }
  );
  if (!result.ok) {
    const { status, error: message, code, issues } = result;
    // A stale save gets the prices as they are now, to compare with.
    const page = code === "STALE" ? await pricingPage(session.role) : undefined;
    return privateJson({ error: message, code, issues, page }, { status });
  }
  return privateJson(await pricingPage(session.role));
}
