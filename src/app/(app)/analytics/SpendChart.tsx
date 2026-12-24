"use client";

import { useState } from "react";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { step } from "@/components/layout/motion";

export type DayPoint = { key: string; label: string; value: number };

/** Rounds the axis top up to 1, 2 or 5 times a power of ten. */
function niceMax(value: number): number {
  if (value <= 0) return 1000;
  const unit = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((m) => m * unit >= value) ?? 10;
  return step * unit;
}

function tickLabel(value: number): string {
  if (value >= 1_000_000) return `₦${Number((value / 1_000_000).toFixed(1))}M`;
  if (value >= 1_000) return `₦${Number((value / 1_000).toFixed(1))}k`;
  return `₦${value}`;
}

/** One column per day. Hover or tap a column to read it; the same numbers are in the table below. */
export function SpendChart({ days }: { days: DayPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...days.map((d) => d.value)));
  const point = active === null ? null : days[active];
  const middle = days[Math.floor(days.length / 2)];

  return (
    <div>
      <div className="flex gap-2 pt-10" aria-hidden>
        <div className="num relative h-44 w-10 shrink-0 text-right text-[11px] text-ink/60">
          {[1, 0.5, 0].map((ratio) => (
            <span
              key={ratio}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: `${(1 - ratio) * 100}%` }}
            >
              {tickLabel(max * ratio)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-44" onPointerLeave={(e) => {
            // A lifted finger also "leaves"; keep the tapped day readable.
            if (e.pointerType === "mouse") setActive(null);
          }}>
            {[0, 50, 100].map((top) => (
              <span
                key={top}
                className="absolute inset-x-0 border-t border-line"
                style={{ top: `${top}%` }}
              />
            ))}
            <div className="absolute inset-0 flex items-stretch gap-0.5">
              {days.map((day, i) => (
                <span
                  key={day.key}
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                  className={cn("flex min-w-0 flex-1 items-end justify-center", active === i && "bg-well")}
                >
                  {day.value > 0 && (
                    <span
                      className="grow-y relative w-full max-w-6 origin-bottom rounded-t-[4px] bg-chart-1"
                      // A short ripple across the month, not thirty separate steps.
                      data-reveal="line-y"
                      data-reveal-delay={i * 8}
                      style={{ ...step(i * 0.2), height: `${Math.max(2, (day.value / max) * 100)}%` }}
                    />
                  )}
                </span>
              ))}
            </div>
            {point && active !== null && (
              <div
                className="pointer-events-none absolute -top-10 z-10 whitespace-nowrap rounded-lg bg-forest px-2.5 py-1.5 text-xs text-white shadow-lift"
                style={{
                  left: `${((active + 0.5) / days.length) * 100}%`,
                  transform: `translateX(-${((active + 0.5) / days.length) * 100}%)`,
                }}
              >
                {point.label} · <span className="num font-semibold">{formatNaira(point.value)}</span>
              </div>
            )}
          </div>
          <div className="num mt-2 flex justify-between text-[11px] text-ink/60">
            <span>{days[0]?.label}</span>
            <span>{middle?.label}</span>
            <span>{days[days.length - 1]?.label}</span>
          </div>
        </div>
      </div>

      <details className="smooth-details group mt-3 border-t border-line pt-1">
        <summary className="flex min-h-11 cursor-pointer items-center text-[13px] font-semibold text-brand hover:text-brand-hover lg:min-h-9">
          View as table
        </summary>
        <div className="max-h-64 overflow-y-auto rounded-control border border-line">
          <table className="data-table">
            <caption className="sr-only">Successful spend per day, last 30 days</caption>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col" className="amount">Spent</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((day) => (
                <tr key={day.key}>
                  <th scope="row" className="!h-10 !bg-card border-b border-line">{day.label}</th>
                  <td className="amount num">{formatNaira(day.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
