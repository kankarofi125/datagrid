"use client";

import { cn } from "@/lib/cn";

type Props = {
  steps: string[];
  activeIndex: number;
  className?: string;
};

/** Slim segmented progress bar with "Step n of N" for multi-step flows. */
export function AuthProgressRail({ steps, activeIndex, className }: Props) {
  const current = Math.min(Math.max(activeIndex, 0), steps.length - 1);
  return (
    <div className={cn("w-full", className)}>
      <p className="flex items-baseline justify-between gap-3 text-xs leading-5">
        <span className="num font-semibold text-ink">
          Step {current + 1} of {steps.length}
        </span>
        <span className="truncate text-ink/60">{steps[current]}</span>
      </p>
      <ol className="mt-1.5 flex gap-1.5" aria-label="Progress">
        {steps.map((label, i) => (
          <li
            key={label}
            aria-current={i === current ? "step" : undefined}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors duration-200",
              i <= current ? "bg-brand" : "bg-line"
            )}
          >
            <span className="sr-only">{label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
