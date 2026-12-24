import { adminGate } from "@/lib/admin";
import { isSameOriginRequest } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { pricingPage } from "@/lib/pricing/admin";
import { refreshProviderPrices } from "@/lib/pricing/providers";

/** Providers can take a while to answer. */
export const maxDuration = 60;

const JUST_CHECKED_MS = 15_000;

/** Reads the providers' price lists now. Never places an order. */
export async function POST(req: Request) {
  if (!isSameOriginRequest(req, { allowTrustedCustomerSubdomains: false })) {
    return privateJson({ error: "Forbidden" }, { status: 403 });
  }
  const { session, error } = await adminGate();
  if (error) return error;

  const page = await pricingPage(session.role);
  const { connected, checkedAt } = page.prices;
  const justChecked = checkedAt && Date.now() - Date.parse(checkedAt) < JUST_CHECKED_MS;
  if (!connected || justChecked) return privateJson(page);

  await refreshProviderPrices();
  return privateJson(await pricingPage(session.role));
}
