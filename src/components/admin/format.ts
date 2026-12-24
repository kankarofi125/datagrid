import { formatServiceLabel } from "@/components/ui/StatusBadge";

/** Presentation-only formatters shared by the admin console. */

const compact = new Intl.NumberFormat("en-NG", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const whole = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 });

/** Short naira for axes and tight tiles: ₦950, ₦4,517, ₦112.9K, ₦1.2M. */
export function compactNaira(value: number): string {
  const n = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(n);
  const body = abs >= 10_000 ? compact.format(abs) : whole.format(abs);
  return `${n < 0 && body !== "0" ? "−" : ""}₦${body}`;
}

export function formatCount(value: number): string {
  return whole.format(value);
}

/** "2026-12-22" → "22 Dec" (the key is already a Lagos calendar day). */
export function formatDayKey(key: string, long = false): string {
  const d = new Date(`${key}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return key;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(long ? { weekday: "short" as const } : null),
    timeZone: "UTC",
  });
}

/** Display name for a provider code. */
export function wholesalerLabel(code: string): string {
  const map: Record<string, string> = {
    alrahuz: "Alrahuz",
    gladtidings: "Gladtidings",
    gsubz: "Gsubz",
    peyflex: "Peyflex",
    easyaccess: "Easy Access",
    vtpass: "VTpass",
    clubkonnect: "ClubKonnect",
    prembly: "Prembly",
    router_data: "Auto routing",
    direct: "Direct",
  };
  return map[code.toLowerCase()] || code.toUpperCase();
}

/** The API falls back to raw service codes ("MTN DATA", "WALLET_TRANSFER"). */
export function orderTitle(planLabel: string | null | undefined, service: string): string {
  const label = formatServiceLabel(service);
  if (!planLabel || planLabel === service) return label;
  // A bare package code ("RESULT", "PADI") means little without its service.
  if (/^[A-Z][A-Z0-9_-]*$/.test(planLabel)) {
    const code = planLabel.toLowerCase().replace(/[_-]+/g, " ");
    return `${label} · ${code.charAt(0).toUpperCase()}${code.slice(1)}`;
  }
  const named = planLabel.replace(
    /^(NINEMOBILE|AIRTEL|GLO)\b/,
    (code) => ({ NINEMOBILE: "9mobile", AIRTEL: "Airtel", GLO: "Glo" })[code] ?? code
  );
  return named.endsWith(` ${service}`)
    ? `${named.slice(0, -service.length)}${label}`
    : named;
}
