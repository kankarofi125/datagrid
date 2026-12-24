/** Day grouping for activity and statement lists. Days are Nigerian (Africa/Lagos). */

const KEY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Lagos",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const LABEL = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const TIME = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "2026-12-22" in Lagos. */
export function lagosDayKey(value: string | Date): string {
  return KEY.format(new Date(value));
}

export function lagosTime(value: string | Date): string {
  return TIME.format(new Date(value));
}

function dayLabel(iso: string): string {
  const key = lagosDayKey(iso);
  const now = Date.now();
  if (key === lagosDayKey(new Date(now))) return "Today";
  if (key === lagosDayKey(new Date(now - 86_400_000))) return "Yesterday";
  return LABEL.format(new Date(iso));
}

/** Groups already-sorted rows by day, keeping their order. */
export function groupByDay<T extends { createdAt: string }>(
  rows: T[]
): { key: string; label: string; rows: T[] }[] {
  const groups: { key: string; label: string; rows: T[] }[] = [];
  for (const row of rows) {
    const key = lagosDayKey(row.createdAt);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.rows.push(row);
    else groups.push({ key, label: dayLabel(row.createdAt), rows: [row] });
  }
  return groups;
}
