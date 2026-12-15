/** Shared app destinations — desktop sidebar + mobile drawer */
export const APP_NAV = [
  { href: "/dashboard", label: "Home", mono: "01", group: "Overview" },
  { href: "/wallet", label: "Wallet & Transfers", mono: "02", group: "Overview" },
  { href: "/history", label: "Activity & Receipts", mono: "03", group: "Overview" },
  { href: "/analytics", label: "Analytics", mono: "04", group: "Overview" },
  { href: "/services", label: "Services", mono: "05", group: "Services" },
  { href: "/schedules", label: "Auto-Pay Schedules", mono: "06", group: "Services" },
  { href: "/referrals", label: "Referrals & Cashback", mono: "07", group: "Account" },
  { href: "/agent", label: "Agent & API", mono: "08", group: "Account" },
  { href: "/settings", label: "Profile & Security", mono: "09", group: "Account" },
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
  if (!tier || tier === "T0") return "Standard Account";
  if (tier === "T1") return "Tier 1 Verified";
  if (tier === "T2") return "Tier 2 Verified";
  if (tier === "T3") return "Tier 3 Verified";
  return `${tier} Verified`;
}
