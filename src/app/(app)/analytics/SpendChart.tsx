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

  const last = days.length - 1;

  return (
    <div>
      <div className="relative mt-12" aria-hidden>
        <div
          className="relative h-44 lg:h-52"
          onPointerLeave={(e) => {
            // A lifted finger also "leaves"; keep the tapped day readable.
            if (e.pointerType === "mouse") setActive(null);
          }}
        >
          {[1, 0.5].map((ratio) => (
            <span
              key={ratio}
              className="num absolute inset-x-0 border-t border-line pt-1 text-xs text-ink/72"
              style={{ top: `${(1 - ratio) * 100}%` }}
            >
              {tickLabel(max * ratio)}
            </span>
          ))}
          <div className="absolute inset-0 flex items-stretch gap-[3px] lg:gap-1.5">
            {days.map((day, i) => (
              <span
                key={day.key}
                onPointerEnter={() => setActive(i)}
                onPointerDown={() => setActive(i)}
                className="flex min-w-0 flex-1 items-end"
              >
                {/* Every day has its square; a day with purchases stands taller, and today is lit. */}
                <span
                  className={cn(
                    "grow-y w-full origin-bottom rounded-[3px] transition-colors lg:rounded-[6px]",
                    active === i ? "bg-white" : i === last ? "bg-brand" : day.value > 0 ? "bg-[#8fb8a3]" : "bg-white/14"
                  )}
                  data-reveal="line-y"
                  data-reveal-delay={i * 8}
                  style={{ ...step(i * 0.2), height: `max(${(day.value / max) * 100}%, 0.625rem)` }}
                />
              </span>
            ))}
          </div>
          {point && active !== null && (
            <div
              className="pointer-events-none absolute -top-10 z-10 whitespace-nowrap rounded-[10px] bg-paper px-3 py-1.5 text-[13px] text-paper-ink"
              style={{
                left: `${((active + 0.5) / days.length) * 100}%`,
                transform: `translateX(-${((active + 0.5) / days.length) * 100}%)`,
              }}
            >
              {point.label} <span className="num font-bold">{formatNaira(point.value)}</span>
            </div>
          )}
        </div>
        <div className="num mt-2.5 flex justify-between text-xs text-ink/72">
          <span>{days[0]?.label}</span>
          <span>{middle?.label}</span>
          <span>Today</span>
        </div>
      </div>

      <details className="smooth-details group mt-3">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center text-sm font-semibold text-ink/80 underline decoration-ink/40 underline-offset-4 hover:text-ink">
          View as table
        </summary>
        <div className="max-h-64 overflow-y-auto rounded-[16px] bg-well">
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
                  <th scope="row" className="h-10! text-sm! font-semibold!">{day.label}</th>
                  <td className="amount num h-10! text-sm">{formatNaira(day.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
