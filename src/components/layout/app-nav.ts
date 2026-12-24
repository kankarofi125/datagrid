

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
