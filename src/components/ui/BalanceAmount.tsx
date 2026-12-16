import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";

export function BalanceAmount({
  amount,
  hidden = false,
  compact = false,
  variant = "hero",
  className,
  koboClassName,
}: {
  amount: number | string;
  hidden?: boolean;
  compact?: boolean;
  variant?: "hero" | "card" | "compact" | "kpi";
  className?: string;
  koboClassName?: string;
}) {
  const formatted = hidden ? "₦••••••" : formatNaira(amount, { compact });
  const length = formatted.length;
  const size =
    variant === "compact"
      ? length > 20
        ? "text-[10px]"
        : length > 14
          ? "text-[11px]"
          : "text-xs"
      : variant === "kpi"
        ? length > 18
          ? "text-[22px] xl:text-[26px]"
          : length > 13
            ? "text-[24px] xl:text-[30px]"
            : "text-[28px] xl:text-[34px]"
      : variant === "card"
        ? length > 21
          ? "text-[22px] sm:text-[26px]"
          : length > 16
            ? "text-[26px] sm:text-[32px]"
            : "text-[34px] sm:text-[40px]"
        : length > 21
          ? "text-[26px] sm:text-[32px]"
          : length > 16
            ? "text-[32px] sm:text-[40px]"
            : "text-[42px] sm:text-[50px]";

  const dotIdx = !hidden && !compact ? formatted.lastIndexOf(".") : -1;
  const whole = dotIdx > 0 ? formatted.slice(0, dotIdx) : formatted;
  const frac = dotIdx > 0 ? formatted.slice(dotIdx) : "";

  return (
    <span
      className={cn(
        "font-num inline-block max-w-full whitespace-nowrap font-bold leading-none tracking-[-0.045em]",
        size,
        className
      )}
      title={hidden ? "Balance hidden" : formatted}
    >
      {whole}
      {frac && (
        <span
          className={cn(
            "text-[0.64em] font-semibold tracking-[-0.02em] opacity-48",
            koboClassName
          )}
        >
          {frac}
        </span>
      )}
    </span>
  );
}
