import { MARK } from "@/lib/brand-colors";
import { cn } from "@/lib/cn";

/**
 * The mark: three squares in the colour of the words around it, one lit.
 * `mark` (default): size it with a width class. `lockup`: mark plus the "DataGrid"
 * wordmark, sized with a text class. Never add your own name text next to it.
 * It follows its tile by itself: forest on light, white on `.forest-card` and in dark.
 */
export function BrandLogo({
  variant = "mark",
  className,
  alt = "DataGrid",
}: {
  variant?: "lockup" | "mark";
  className?: string;
  alt?: string;
}) {
  const lockup = variant === "lockup";
  const label = lockup || !alt ? undefined : alt;
  const mark = (
    <svg
      viewBox={`0 0 ${MARK.size} ${MARK.size}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("block aspect-square shrink-0 text-forest", lockup ? "w-[1.3em]" : className)}
    >
      {MARK.at.map(([x, y], i) => (
        <rect
          key={i}
          x={x}
          y={y}
          width={MARK.square}
          height={MARK.square}
          rx={MARK.radius}
          fill={i === 3 ? "var(--brand)" : "currentColor"}
        />
      ))}
    </svg>
  );
  if (!lockup) return mark;

  return (
    <span
      className={cn("display inline-flex shrink-0 items-center gap-[0.45em] text-xl text-forest", className)}
    >
      {mark}
      DataGrid
    </span>
  );
}
