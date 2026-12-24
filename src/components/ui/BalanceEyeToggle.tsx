"use client";

import { cn } from "@/lib/cn";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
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
        "balance-eye inline-flex shrink-0 items-center justify-center border border-transparent bg-transparent transition pressable",
        "text-current opacity-70 hover:opacity-100",
        className
      )}
    >
      <Icon name={hidden ? "eye-off" : "eye"} size={18} className={iconClassName} />
    </button>
  );
}

/**
 * Amount + eye toggle; respects the shared hide preference.
 * Eye is always vertically centered beside the amount (no stray top margin).
 */
export function BalanceWithEye({
  amount,
  variant = "hero",
  compact,
  className,
  rowClassName,
  eyeClassName,
}: {
  amount: number | string;
  variant?: "hero" | "card" | "compact";
  compact?: boolean;
  className?: string;
  rowClassName?: string;
  eyeClassName?: string;
}) {
  const { hidden } = useBalanceHidden();
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-1.5",
        rowClassName
      )}
    >
      <BalanceAmount
        amount={amount}
        hidden={hidden}
        variant={variant}
        compact={compact}
        className={className}
      />
      <BalanceEyeButton className={eyeClassName} />
    </div>
  );
}
