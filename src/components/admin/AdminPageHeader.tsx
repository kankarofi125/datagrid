import { cn } from "@/lib/cn";

/**
 * Sleek, compact Admin ERP workspace header strip.
 * Avoids repeating giant uppercase page headers beneath the unified topbar;
 * keeps focus on concise context and primary workspace actions.
 */
export function AdminPageHeader({
  kicker,
  title,
  description,
  actions,
  preserveCase = false,
  monoTitle = false,
  className,
}: {
  kicker?: string;
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  preserveCase?: boolean;
  monoTitle?: boolean;
  className?: string;
}) {
  const cleanTitle = title ? title.replace(/\.+$/, "") : "";

  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="min-w-0">
        {kicker ? (
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45 lg:text-[11px]">
            {kicker}
          </p>
        ) : null}
        {cleanTitle ? (
          <h1
            className={cn(
              "break-words text-[18px] font-semibold tracking-[-0.02em] text-ink sm:text-[20px] lg:text-[22px]",
              kicker && "mt-0.5",
              monoTitle && "font-mono-num break-all text-base sm:text-lg lg:text-xl"
            )}
          >
            {preserveCase || monoTitle
              ? cleanTitle
              : cleanTitle.length <= 28
                ? cleanTitle
                    .toLowerCase()
                    .replace(/\b\w/g, (c) => c.toUpperCase())
                : cleanTitle}
          </h1>
        ) : null}
        {description ? (
          <p className="mt-0.5 text-xs leading-snug text-ink/58 sm:text-[13px] lg:text-sm">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
