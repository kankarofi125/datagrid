import { getSession } from "@/lib/auth/session";
import { isAgentRole } from "@/lib/commissions";
import { privateJson } from "@/lib/http-cache";
import { getIdentityCatalog } from "@/lib/identity/catalog";
import { getPremblyMode, isPremblyConfigured } from "@/lib/identity/prembly";
import { readPricingRules } from "@/lib/pricing/quote";

export async function GET() {
  const session = await getSession();
  const isAgent = session?.role ? isAgentRole(session.role) : false;
  const [catalog, rules] = await Promise.all([getIdentityCatalog(), readPricingRules()]);
  const onSale = rules.services.IDENTITY;
  const mode = getPremblyMode();

  return privateJson({
    configured: isPremblyConfigured(),
    mode,
    sandboxMode: mode === "SANDBOX",
    /** False: switched off by an admin. */
    onSale,
    services: catalog
      .filter((s) => onSale && s.isActive)
      .map((s) => ({
        code: s.code,
        name: s.name,
        shortName: s.shortName,
        tagline: s.tagline,
        description: s.description,
        category: s.category,
        inputLabel: s.inputLabel,
        inputPlaceholder: s.inputPlaceholder,
        inputHint: s.inputHint,
        supportsPremiumSlip: s.supportsPremiumSlip,
        requiresCompanyType: Boolean(s.requiresCompanyType),
        price: isAgent ? s.resellerPrice : s.retailPrice,
        retailPrice: s.retailPrice,
      })),
  });
}
