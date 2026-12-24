import { cn } from "@/lib/cn";

/**
 * The mark as a working part. Size it with a text class (`text-base` is 16px).
 *   <Squares busy />    the light goes round: something is on its way
 *   <Squares lit={2} /> two of four filled: how far an order is; the fourth is the amber one
 *   <Squares />         the mark, standing still
 */
export function Squares({
  busy,
  lit,
  label,
  className,
}: {
  busy?: boolean;
  lit?: 0 | 1 | 2 | 3 | 4;
  /** Read out by screen readers; without it the squares are decoration. */
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn("squares", className)}
      data-busy={busy || undefined}
      data-lit={busy ? undefined : lit}
      data-mark={!busy && lit === undefined ? "" : undefined}
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
