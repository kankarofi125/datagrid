import { cn } from "@/lib/cn";

/**
 * The page's own actions under the top bar, which already shows its name. The
 * heading is there for screen readers; `monoTitle` (a reference) is shown.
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
  /** Only for a line the page cannot do without. */
  description?: string;
  actions?: React.ReactNode;
  preserveCase?: boolean;
  monoTitle?: boolean;
  className?: string;
}) {
  const cleanTitle = title ? title.replace(/\.+$/, "") : "";
  const visible = Boolean(kicker || description || (cleanTitle && monoTitle));
  const heading = cleanTitle ? (
    <h1
      className={cn(
        monoTitle ? "num display break-all text-xl text-ink lg:text-2xl" : "sr-only",
        !preserveCase && !monoTitle && "first-letter:uppercase"
      )}
    >
      {cleanTitle}
    </h1>
  ) : null;

  if (!visible && !actions) return heading;

  return (
    <div
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="min-w-0">
        {kicker ? <p className="eyebrow">{kicker}</p> : null}
        {heading}
        {description ? <p className="text-[13px] text-ink/65">{description}</p> : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:ml-auto">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
