/** Shared app destinations — desktop sidebar + mobile drawer */
export const APP_NAV = [
  { href: "/dashboard", label: "Home", mono: "01", group: "Overview" },
  { href: "/wallet", label: "Wallet & transfers", mono: "02", group: "Overview" },
  { href: "/history", label: "Activity & receipts", mono: "03", group: "Overview" },
  { href: "/analytics", label: "Analytics", mono: "04", group: "Overview" },
  { href: "/services", label: "Services", mono: "05", group: "Services" },
  { href: "/schedules", label: "Auto-pay schedules", mono: "06", group: "Services" },
  { href: "/referrals", label: "Referrals & rewards", mono: "07", group: "Account" },
  { href: "/agent", label: "Agent & API", mono: "08", group: "Account" },
  { href: "/settings", label: "Profile & security", mono: "09", group: "Account" },
] as const;

export function getUserInitials(name?: string, phone?: string): string {
  const clean = (name || "").trim();
  if (clean) {
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
    return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
  }
  const digits = (phone || "").replace(/\D/g, "");
  return digits.length >= 2 ? digits.slice(-2) : "DG";
}

export function formatKycTierLabel(tier?: string): string {
  if (!tier || tier === "T0") return "Standard account";
  if (tier === "T1") return "Tier 1 verified";
  if (tier === "T2") return "Tier 2 verified";
  if (tier === "T3") return "Tier 3 verified";
  return `${tier} verified`;
}
