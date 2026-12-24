import type { DedicatedAccountInfo } from "@/components/settings/DedicatedAccountCard";

export type ProfileSummary = {
  name: string | null;
  email: string | null;
  phoneLocal: string;
  referralCode: string;
  kycTier: string;
  kycStatus: string;
  role: string;
  lifetimeVolume: number;
  pinHash: boolean;
  totpEnabled: boolean;
  isActive: boolean;
  googleLinked?: boolean;
  virtualAccount: DedicatedAccountInfo | null;
  _count: {
    transactions: number;
    beneficiaries: number;
    schedules: number;
    referrals: number;
    tickets: number;
  };
};

export function initialsOf(name: string | null) {
  return (
    (name?.trim() || "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0] || "")
      .join("")
      .toUpperCase() || "IP"
  );
}

export function tierLabel(tier: string) {
  if (!tier || tier === "T0") return "Standard";
  return tier.replace(/^T(\d)$/, "Tier $1");
}

/** What the tier means, using only what the app actually does. */
export function tierNote(profile: ProfileSummary) {
  return profile.virtualAccount
    ? "You have your own bank account number for adding money."
    : "Add your NIN or BVN to get your own account number. This moves a Standard account to Tier 1.";
}
