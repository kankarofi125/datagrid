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

/** Fills whole rows with two, three or four columns. */
const FIRST = 12;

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
    <div className="space-y-1.5">
      <div
        key={arriveKey}
        role="group"
        aria-label={label}
        className={cn("grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-4", arriving && "rise-group")}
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
                "option-card pressable flex min-w-0 flex-col items-start gap-1 p-3.5 text-left",
                showAll && index >= FIRST && "rise [--i:0]!"
              )}
            >
              <span
                className={cn(
                  "num max-w-full text-ink",
                  compactTitle
                    ? "break-words text-[15px] font-bold leading-5"
                    : "display whitespace-nowrap text-[30px] leading-9"
                )}
              >
                {item.title}
              </span>
              {item.meta && <span className="max-w-full text-xs leading-4 text-ink/65">{item.meta}</span>}
              <span
                className={cn(
                  "num mt-auto pt-2 font-bold text-ink",
                  compactTitle ? "display text-[22px]" : "text-base"
                )}
              >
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
          className="pressable flex h-11 w-full items-center justify-center gap-1.5 rounded-control bg-well text-[13px] font-bold text-ink hover:bg-well-2"
        >
          {showAll ? "Show fewer" : `Show all ${items.length}`}
          <Icon name={showAll ? "chevron-up" : "chevron-down"} size={16} />
        </button>
      )}
    </div>
  );
}
