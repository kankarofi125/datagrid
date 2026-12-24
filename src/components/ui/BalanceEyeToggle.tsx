"use client";

import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";

export function BalanceEyeButton({
  className,
  iconClassName,
}: {
  className?: string;
  iconClassName?: string;
}) {
  const { hidden, toggle } = useBalanceHidden();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle();
      }}
      aria-label={hidden ? "Show balance" : "Hide balance"}
      aria-pressed={hidden}
      title={hidden ? "Show balance" : "Hide balance"}
      className={cn(
        // Compact ghost control — no large white disc
        "balance-eye inline-flex shrink-0 items-center justify-center transition pressable",
        "text-current opacity-70 hover:opacity-100",
        className
      )}
    >
      <Icon name={hidden ? "eye-off" : "eye"} size={18} className={iconClassName} />
    </button>
  );
}
