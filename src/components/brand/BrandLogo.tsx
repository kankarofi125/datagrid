import Image from "next/image";
import { cn } from "@/lib/cn";

const MARK_SRC = "/brand/datagrid-mark.svg";
/** White tile, navy letters: the navy tile disappears on navy. */
const MARK_LIGHT_SRC = "/brand/datagrid-mark-light.svg";

/**
 * `mark` (default): logo mark; size it with a width class.
 * `lockup`: mark plus the "DataGrid" wordmark. Never add your own name text next to it.
 * `tone="inverse"` is for navy backgrounds.
 * `instant`: drawn in the very frame it appears, for a copy that takes over mid-animation.
 */
export function BrandLogo({
  variant = "mark",
  tone = "default",
  className,
  priority = false,
  instant = false,
  alt = "DataGrid",
}: {
  variant?: "lockup" | "mark";
  tone?: "default" | "inverse";
  className?: string;
  priority?: boolean;
  instant?: boolean;
  alt?: string;
}) {
  const lockup = variant === "lockup";

  const mark = (
    <span
      className={cn(
        "relative block aspect-square shrink-0",
        lockup ? "w-9" : className
      )}
    >
      <Image
        src={tone === "inverse" ? MARK_LIGHT_SRC : MARK_SRC}
        alt={lockup ? "" : alt}
        priority={priority}
        loading={instant ? "eager" : undefined}
        decoding={instant ? "sync" : undefined}
        fill
        unoptimized
        className={tone === "inverse" ? undefined : "dark:hidden"}
      />
      {/* Lazy and hidden, so light pages never download it. */}
      {tone !== "inverse" && (
        <Image
          src={MARK_LIGHT_SRC}
          alt={lockup ? "" : alt}
          fill
          unoptimized
          className="hidden dark:block"
        />
      )}
    </span>
  );

  if (!lockup) return mark;

  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2.5", className)}>
      {mark}
      <span
        className={cn(
          "text-xl font-semibold leading-none tracking-[-0.03em]",
          tone === "inverse" ? "text-white" : "text-navy"
        )}
      >
        DataGrid
      </span>
    </span>
  );
}
