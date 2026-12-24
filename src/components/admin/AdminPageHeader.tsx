import { cn } from "@/lib/cn";

/**
 * Page intro under the top bar: optional eyebrow and title, one line of context
 * and the page's primary actions. Titles are shown as written (sentence case).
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
        {kicker ? <p className="eyebrow">{kicker}</p> : null}
        {cleanTitle ? (
          <h1
            className={cn(
              "break-words text-lg font-semibold tracking-[-0.015em] text-ink lg:text-[22px]",
              kicker && "mt-0.5",
              monoTitle && "num break-all text-base sm:text-lg lg:text-xl",
              !preserveCase && !monoTitle && "first-letter:uppercase"
            )}
          >
            {cleanTitle}
          </h1>
        ) : null}
        {description ? (
          <p className="mt-0.5 text-[13px] leading-snug text-ink/60 lg:text-sm">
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
