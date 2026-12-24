"use client";

import { cn } from "@/lib/cn";
import { NETWORK_LABELS, type NetworkCode } from "@/lib/phone";

/** Order on screen, and each network's own colour with words that can be read on it. */
export const NETWORK_LOOK: { code: NetworkCode; square: string; chosen: string }[] = [
  { code: "MTN", square: "bg-mtn", chosen: "bg-mtn text-paper-ink" },
  { code: "AIRTEL", square: "bg-airtel", chosen: "bg-airtel text-white" },
  { code: "GLO", square: "bg-glo", chosen: "bg-glo text-paper-ink" },
  { code: "NINEMOBILE", square: "bg-ninemobile", chosen: "bg-ninemobile text-paper-ink" },
];

/** Four networks, four squares. The chosen one is in the network's own colour. */
export function NetworkSquares({
  value,
  onChange,
  disabled,
  className,
}: {
  value: NetworkCode | null;
  onChange: (code: NetworkCode) => void;
  disabled?: (code: NetworkCode) => boolean;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-4 gap-1.5 lg:gap-2", className)} role="group" aria-label="Network">
      {NETWORK_LOOK.map(({ code, square, chosen }) => {
        const on = value === code;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={on}
            disabled={disabled?.(code)}
            onClick={() => onChange(code)}
            className={cn(
              "pressable flex h-16 min-w-0 flex-col items-start justify-between rounded-[18px] p-2.5 text-[13px] font-bold disabled:opacity-40",
              on ? chosen : "bg-well text-ink hover:bg-well-2"
            )}
          >
            <span aria-hidden className={cn("h-3 w-3 rounded-[4px]", on ? "bg-current" : square)} />
            <span className="max-w-full truncate leading-none">{NETWORK_LABELS[code]}</span>
          </button>
        );
      })}
    </div>
  );
}
