import type { IconName } from "@/components/ui/Icon";

export type IdentityMeta = {
  /** Database the lookup is run against. */
  registry: string;
  short: string;
  icon: IconName;
  expectedLen?: number;
};

export const IDENTITY_META: Record<string, IdentityMeta> = {
  NIN_VERIFY: { registry: "NIMC", short: "NIN", icon: "id-card", expectedLen: 11 },
  NIN_PHONE: { registry: "NIMC", short: "NIN by phone", icon: "phone", expectedLen: 11 },
  BVN_VERIFY: { registry: "NIBSS", short: "BVN", icon: "bank", expectedLen: 11 },
  NIN_TIN: { registry: "FIRS", short: "TIN", icon: "receipt", expectedLen: 11 },
  CAC_CHECK: { registry: "CAC", short: "CAC", icon: "shield" },
  VEHICLE_PLATE: { registry: "FRSC", short: "Vehicle", icon: "search" },
};

export function formatGroupedDigits(raw?: string, code?: string): string {
  if (!raw) return "—";
  const digits = raw.replace(/\D/g, "");
  if (code === "NIN_PHONE" && digits.length >= 4) {
    if (digits.length <= 4) return digits;
    if (digits.length <= 7) return `${digits.slice(0, 4)} ${digits.slice(4)}`;
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 11)}`;
  }
  if (digits.length > 7) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  if (digits.length > 4) {
    return `${digits.slice(0, 4)} ${digits.slice(4)}`;
  }
  return raw;
}
