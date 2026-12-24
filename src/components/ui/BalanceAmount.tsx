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
        ? "text-[11px]"
        : "text-xs"
      : variant === "kpi"
        ? length > 18
          ? "text-[20px] xl:text-[24px]"
          : length > 13
            ? "text-[22px] xl:text-[28px]"
            : "text-[26px] xl:text-[32px]"
      : variant === "card"
        ? length > 21
          ? "text-[22px] sm:text-[26px]"
          : length > 16
            ? "text-[24px] sm:text-[30px]"
            : "text-[32px] sm:text-[40px]"
        : length > 18
          ? "text-[24px] lg:text-[34px]"
          : length > 14
            ? "text-[30px] lg:text-[44px]"
            : length > 11
              ? "text-[36px] lg:text-[54px]"
              : "text-[44px] lg:text-[64px]";

  const dotIdx = !hidden && !compact ? formatted.lastIndexOf(".") : -1;
  const whole = dotIdx > 0 ? formatted.slice(0, dotIdx) : formatted;
  const frac = dotIdx > 0 ? formatted.slice(dotIdx) : "";

  return (
    <span
      className={cn(
        "num inline-block max-w-full whitespace-nowrap font-bold leading-none tracking-[-0.03em]",
        variant !== "compact" && "display",
        size,
        className
      )}
      title={hidden ? "Balance hidden" : formatted}
    >
      {whole}
      {frac && (
        <span
          className={cn(
            "font-medium tracking-[-0.01em]",
            // At compact sizes a scaled-down kobo is too small to read.
            variant === "compact" ? "opacity-85" : "text-[0.6em] opacity-60",
            koboClassName
          )}
        >
          {frac}
        </span>
      )}
    </span>
  );
}
