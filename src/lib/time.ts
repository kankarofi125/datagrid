/** Fixed Nigeria timezone for all app clocks and timestamps. */
export const NIGERIA_TIME_ZONE = "Africa/Lagos";

/** Date + time in Nigeria (no city/state label). */
export function formatNigeriaDateTime(
  value: string | Date | number | null | undefined,
  opts?: { withSeconds?: boolean; dateOnly?: boolean }
): string {
  if (value == null) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  if (opts?.dateOnly) {
    return new Intl.DateTimeFormat("en-NG", {
      timeZone: NIGERIA_TIME_ZONE,
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(date);
  }

  return new Intl.DateTimeFormat("en-NG", {
    timeZone: NIGERIA_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...(opts?.withSeconds ? { second: "2-digit" as const } : {}),
    hour12: false,
  }).format(date);
}
