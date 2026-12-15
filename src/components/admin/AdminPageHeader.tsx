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
  className,
}: {
  kicker?: string;
  title?: string;
  description?: string;
  actions?: React.ReactNode;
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
        {kicker && !description ? (
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            {kicker}
          </p>
        ) : null}
        {cleanTitle ? (
          <h1 className="text-[19px] font-semibold tracking-[-0.02em] text-ink sm:text-[21px]">
            {cleanTitle.length <= 28
              ? cleanTitle
                  .toLowerCase()
                  .replace(/\b\w/g, (c) => c.toUpperCase())
              : cleanTitle}
          </h1>
        ) : null}
        {description ? (
          <p className="mt-0.5 text-[13px] leading-snug text-ink/55">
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
