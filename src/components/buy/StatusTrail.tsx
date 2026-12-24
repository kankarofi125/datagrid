"use client";

import { cn } from "@/lib/cn";
import { customerTrail } from "@/lib/receipt-text";

const ORDER = ["PENDING", "PROCESSING", "DELIVERED", "FAILED", "REFUNDED"] as const;
const DISPLAY = ["PENDING", "PROCESSING", "DELIVERED"] as const;

function sentence(status: string) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export function StatusTrail({
  steps,
  activeStatus,
}: {
  steps?: { at: string; status: string; note?: string }[];
  activeStatus?: string;
}) {
  const current = (activeStatus || steps?.[steps.length - 1]?.status || "PENDING").toUpperCase();
  const ended = current === "FAILED" || current === "REFUNDED";

  return (
    <div aria-live="polite" aria-atomic="false" className="rounded-control border border-line p-3">
      <ol className="flex items-center justify-between gap-1">
        {DISPLAY.map((s, i) => {
          const idx = ORDER.indexOf(current as (typeof ORDER)[number]);
          const sIdx = ORDER.indexOf(s);
          const done =
            current === "DELIVERED" ? true : ended ? sIdx <= 1 : sIdx <= idx;
          return (
            <li key={s} className="flex flex-1 flex-col items-center gap-1">
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full",
                  ended && i === 2
                    ? current === "FAILED" ? "bg-danger" : "bg-steel"
                    : current === "PROCESSING" && s === current
                      ? "pulse-dot bg-warning"
                      : done ? "bg-success" : "bg-line-strong"
                )}
              />
              <span className="text-[11px] text-ink/65">
                {sentence(ended && i === 2 ? current : s)}
              </span>
            </li>
          );
        })}
      </ol>
      {steps && steps.length > 0 && (
        <ul className="mt-3 max-h-28 space-y-1 overflow-y-auto border-t border-line pt-2">
          {customerTrail(steps).map((s, i) => (
            <li key={i} className="num text-[11px] text-ink/60">
              <span className="font-semibold text-ink">{sentence(s.status)}</span>
              {s.note ? ` · ${s.note}` : ""}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
