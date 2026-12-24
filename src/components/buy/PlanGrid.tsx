"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

export type PlanCardItem = {
  id: string;
  /** Biggest text: data size or bouquet name. */
  title: string;
  meta?: ReactNode;
  price: string;
};

const FIRST = 9;

/** Grid of selectable plan cards with "Show all" for long lists. */
export function PlanGrid({
  items,
  value,
  onSelect,
  label,
  compactTitle = false,
  arriveKey,
  arriving = false,
}: {
  items: PlanCardItem[];
  value: string;
  onSelect: (id: string) => void;
  label: string;
  compactTitle?: boolean;
  /** Changes when a different set of plans is on show. */
  arriveKey?: string;
  arriving?: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  let shown = showAll ? items : items.slice(0, FIRST);
  // The selected plan must never be hidden behind "Show all".
  const selected = items.find((item) => item.id === value);
  if (selected && !shown.includes(selected)) shown = [selected, ...shown.slice(0, FIRST - 1)];

  return (
    <div className="space-y-3">
      <div
        key={arriveKey}
        role="group"
        aria-label={label}
        className={cn("grid grid-cols-2 gap-2.5 sm:grid-cols-3", arriving && "rise-group")}
      >
        {shown.map((item, index) => {
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              data-haptic="selection"
              onClick={() => onSelect(item.id)}
              className={cn(
                "option-card pressable flex min-w-0 flex-col items-start gap-1 p-3.5 text-left lg:p-3 xl:p-3.5",
                showAll && index >= FIRST && "rise [--i:0]!"
              )}
            >
              <Icon name="check-circle" size={18} className={cn("option-card-check", active && "pop [--i:0]")} />
              <span
                className={cn(
                  "num max-w-full font-bold tracking-[-0.02em] text-ink",
                  compactTitle
                    ? "break-words pr-5 text-[15px] leading-5"
                    : "whitespace-nowrap text-2xl leading-8 lg:text-xl xl:text-2xl"
                )}
              >
                {item.title}
              </span>
              {item.meta && <span className="max-w-full text-xs text-ink/65">{item.meta}</span>}
              <span className="num mt-auto pt-1.5 text-[15px] font-semibold text-ink">
                {item.price}
              </span>
            </button>
          );
        })}
      </div>
      {items.length > FIRST && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
          className="pressable flex h-11 w-full items-center justify-center gap-1.5 rounded-control bg-well text-[13px] font-semibold text-ink hover:bg-info-soft"
        >
          {showAll ? "Show fewer" : `Show all ${items.length}`}
          <Icon name={showAll ? "chevron-up" : "chevron-down"} size={16} />
        </button>
      )}
    </div>
  );
}
