import { cn } from "@/lib/cn";
import type { PlanDay } from "@/app/(app)/schedules/next-run";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The day numbers are already Nigerian days, so they are read as UTC. */
const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-NG", { timeZone: "UTC", ...options }).format(date);

/** The coming weeks as squares: forest has a purchase planned, amber is the next one. */
export function PlanCalendar({ days }: { days: PlanDay[] }) {
  const months = Array.from(new Set(days.map((d) => format(d.date, { month: "long" }))));
  const planned = days.filter((d) => d.planned);
  const label = planned.length
    ? `Purchases planned on ${planned.map((d) => format(d.date, { day: "numeric", month: "short" })).join(", ")}.`
    : "No purchases planned.";

  return (
    <div>
      <p className="display text-[26px] text-ink">
        {months.length > 1 ? `${months[0]} to ${months[months.length - 1]}` : months[0]}
      </p>
      <div role="img" aria-label={label} className="mt-4 grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map((name) => (
          <span key={name} className="pb-0.5 text-center text-[11px] font-semibold text-ink/65">
            {name}
          </span>
        ))}
        {days.map((d) => (
          <span
            key={d.day}
            className={cn(
              "num grid aspect-square place-items-center rounded-[10px] text-[13px] font-bold",
              d.next
                ? "bg-brand text-on-brand"
                : d.planned
                  ? "bg-forest text-white"
                  : d.past
                    ? "font-medium text-ink/65"
                    : "bg-well text-ink",
              d.today && "ring-2 ring-inset ring-ink/45"
            )}
          >
            {d.date.getUTCDate()}
          </span>
        ))}
      </div>
    </div>
  );
}
