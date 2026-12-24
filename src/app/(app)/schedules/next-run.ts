/**
 * Display-only mirror of computeNextRun in src/lib/schedules.ts (which imports
 * the database and cannot run in the browser). The server's value is the truth.
 */
const WAT_OFFSET_MS = 60 * 60 * 1000;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function previewNextRun(
  frequency: "DAILY" | "WEEKLY" | "MONTHLY",
  dayOfWeek: number,
  hourWat: number,
  now = new Date()
): Date | null {
  if (!Number.isInteger(hourWat) || hourWat < 0 || hourWat > 23) return null;
  const watNow = new Date(now.getTime() + WAT_OFFSET_MS);
  const next = new Date(watNow);
  next.setUTCHours(hourWat, 0, 0, 0);

  if (frequency === "WEEKLY") {
    let add = (dayOfWeek - next.getUTCDay() + 7) % 7;
    if (add === 0 && next <= watNow) add = 7;
    next.setUTCDate(next.getUTCDate() + add);
  } else if (next <= watNow) {
    if (frequency === "DAILY") {
      next.setUTCDate(next.getUTCDate() + 1);
    } else {
      // Next calendar month, clamped so the 31st does not spill over.
      const day = next.getUTCDate();
      next.setUTCDate(1);
      next.setUTCMonth(next.getUTCMonth() + 1);
      const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
      next.setUTCDate(Math.min(day, last));
    }
  }
  return new Date(next.getTime() - WAT_OFFSET_MS);
}

export function describeSchedule(
  frequency: string,
  dayOfWeek: number | null,
  hour: number,
  minute: number
) {
  const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  if (frequency === "DAILY") return `Every day at ${time}`;
  if (frequency === "WEEKLY") {
    return `Every ${dayOfWeek != null ? WEEKDAYS[dayOfWeek] : "week"} at ${time}`;
  }
  return `Every month at ${time}`;
}
