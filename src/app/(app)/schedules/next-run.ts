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

const DAY_MS = 86_400_000;

/** A day number in Nigeria: whole days since 1970. */
const watDay = (time: number) => Math.floor((time + WAT_OFFSET_MS) / DAY_MS);

/** The same day next month, clamped, as the server steps a monthly schedule. */
function nextMonth(day: number): number {
  const date = new Date(day * DAY_MS);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const last = new Date(Date.UTC(year, month + 2, 0)).getUTCDate();
  return Date.UTC(year, month + 1, Math.min(date.getUTCDate(), last)) / DAY_MS;
}

export type PlanDay = {
  day: number;
  date: Date;
  past: boolean;
  today: boolean;
  planned: boolean;
  next: boolean;
};

/**
 * Whole weeks from this Monday, marking the days an active schedule will buy. Display only:
 * it steps on from each schedule's own next run, which the server worked out.
 */
export function planDays(
  schedules: { frequency: string; nextRunAt: string; isActive: boolean }[],
  now = new Date()
): PlanDay[] {
  const today = watDay(now.getTime());
  // Day 0 (1 January 1970) was a Thursday, three days after a Monday.
  const start = today - ((today + 3) % 7);
  const active = schedules.filter((s) => s.isActive);
  // An overdue run is picked up today.
  const firsts = active.map((s) => Math.max(today, watDay(new Date(s.nextRunAt).getTime())));
  const next = firsts.length ? Math.min(...firsts) : null;
  // Five weeks, or more if the next run is further off.
  const length = Math.max(35, next === null ? 0 : Math.ceil((next - start + 1) / 7) * 7);
  const end = start + length;

  const planned = new Set<number>();
  for (const s of active) {
    const step = (day: number) =>
      s.frequency === "DAILY" ? day + 1 : s.frequency === "WEEKLY" ? day + 7 : nextMonth(day);
    let day = watDay(new Date(s.nextRunAt).getTime());
    if (day < today) {
      planned.add(today);
      while (day <= today) day = step(day);
    }
    for (; day < end; day = step(day)) planned.add(day);
  }

  return Array.from({ length }, (_, i) => {
    const day = start + i;
    return {
      day,
      date: new Date(day * DAY_MS),
      past: day < today,
      today: day === today,
      planned: planned.has(day),
      next: day === next,
    };
  });
}
