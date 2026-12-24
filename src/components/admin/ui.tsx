import Link from "next/link";
import type { ReactNode } from "react";
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { Icon, type IconName } from "@/components/ui/Icon";
import { formatServiceLabel } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/cn";

/*
 * Shared presentational pieces for the admin console. No data fetching.
 * AdminPanel · SegmentedControl · StatTile · DeltaNote · EmptyState ·
 * PanelLink · ServiceTile
 */

/** For a `tbody` or list: the rows fade in, the first ones in turn. No rise, so a scroll area cannot overflow. */
export const ROWS_IN = "rise-group [--rise-by:0px]";

/** White tile with a title row. `flush` removes body padding (tables, lists). */
export function AdminPanel({
  title,
  description,
  actions,
  flush = false,
  className,
  bodyClassName,
  titleId,
  children,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  flush?: boolean;
  className?: string;
  bodyClassName?: string;
  titleId?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("surface flex min-w-0 flex-col overflow-hidden", className)}>
      {title || actions ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3.5 lg:px-5",
            flush ? "border-b border-line pb-2.5" : "pb-0"
          )}
        >
          <div className="min-w-0">
            {title ? (
              <h2 id={titleId} className="text-[17px] font-bold tracking-[-0.02em] text-ink">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-xs text-ink/65">{description}</p>
            ) : null}
          </div>
          {actions ? (
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>
          ) : null}
        </div>
      ) : null}
      <div className={cn("min-w-0 flex-1", !flush && "p-4 pt-3 lg:px-5 lg:pb-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/**
 * Well track with a white thumb. `mode="pressed"` for filters and ranges,
 * `mode="tab"` for tablists (aria-selected).
 */
export function SegmentedControl<T extends string | number>({
  value,
  onChange,
  options,
  label,
  mode = "pressed",
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: ReactNode }[];
  label: string;
  mode?: "pressed" | "tab";
  className?: string;
}) {
  return (
    <div
      role={mode === "tab" ? "tablist" : "group"}
      aria-label={label}
      className={cn("segmented no-scrollbar max-w-full overflow-x-auto", className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role={mode === "tab" ? "tab" : undefined}
          aria-selected={mode === "tab" ? value === o.value : undefined}
          aria-pressed={mode === "pressed" ? value === o.value : undefined}
          onClick={() => onChange(o.value)}
          className="min-w-11"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Signed change with the period it is measured against. */
export function DeltaNote({
  pct,
  versus,
  inverse = false,
  className,
}: {
  /** null when the earlier period had nothing to compare with */
  pct: number | null;
  /** e.g. "previous 30 days" */
  versus: string;
  inverse?: boolean;
  className?: string;
}) {
  if (pct === null) {
    return (
      <p className={cn("text-xs", inverse ? "text-moss-light" : "text-ink/65", className)}>
        No earlier figure to compare
      </p>
    );
  }
  const flat = !Number.isFinite(pct) || Math.abs(pct) < 0.05;
  const up = pct > 0;
  return (
    <p className={cn("flex flex-wrap items-center gap-x-1 text-xs", inverse ? "text-moss-light" : "text-ink/65", className)}>
      {flat ? (
        <span className="font-semibold">No change</span>
      ) : (
        <span
          className={cn(
            "inline-flex items-center gap-0.5 font-semibold",
            up
              ? inverse ? "text-success-bright" : "text-success"
              : inverse ? "text-danger-bright" : "text-danger"
          )}
        >
          <Icon name={up ? "arrow-up-right" : "arrow-down-left"} size={13} />
          <span className="sr-only">{up ? "Up" : "Down"}</span>
          <span className="num">{Math.abs(pct).toFixed(1)}%</span>
        </span>
      )}
      <span>vs {versus}</span>
    </p>
  );
}

/**
 * Headline figure. Use one `tone="forest"` tile per view. The trend sits beside
 * the footer, so it has room at every width the figure does.
 */
export function StatTile({
  label,
  value,
  compactValue,
  title,
  tone = "white",
  badge,
  footer,
  spark,
  href,
  className,
}: {
  label: string;
  value: ReactNode;
  /** Shown instead of `value` below the sm breakpoint. */
  compactValue?: ReactNode;
  title?: string;
  tone?: "white" | "forest";
  badge?: ReactNode;
  footer?: ReactNode;
  spark?: ReactNode;
  href?: string;
  className?: string;
}) {
  const forest = tone === "forest";
  const body = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p className="text-[13px] font-semibold text-ink/72">{label}</p>
        {badge}
      </div>
      <p
        title={title}
        className="num display mt-2 min-w-0 truncate text-[22px] leading-8! text-ink sm:text-[26px]"
      >
        {compactValue != null ? (
          <>
            <span className="sm:hidden">{compactValue}</span>
            <span className="hidden sm:inline">{value}</span>
          </>
        ) : (
          value
        )}
      </p>
      {footer || spark ? (
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-1.5 pt-2">
          <div className="min-w-0">{footer}</div>
          {spark ? <div className="shrink-0">{spark}</div> : null}
        </div>
      ) : null}
    </>
  );
  const cls = cn(
    "flex min-w-0 flex-col p-4",
    forest ? "forest-card" : "surface",
    href && !forest && "surface-interactive",
    className
  );
  return href ? (
    <Link href={href} className={cls}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function EmptyState({
  icon = "info",
  title,
  message,
  action,
  className,
}: {
  icon?: IconName;
  title: string;
  message?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex h-full flex-col items-center justify-center px-4 py-8 text-center", className)}>
      <span className="icon-tile" aria-hidden>
        <Icon name={icon} size={20} />
      </span>
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      {message ? <p className="mt-1 max-w-[36ch] text-[13px] text-ink/65">{message}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

/** "View all" style link for panel headers. */
export function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-0.5 whitespace-nowrap text-[13px] font-semibold text-brand hover:text-brand-hover lg:min-h-8"
    >
      {children}
      <Icon name="chevron-right" size={16} />
    </Link>
  );
}

const SERVICE_GLYPHS: Record<string, GlyphName> = {
  DATA: "data",
  AIRTIME: "airtime",
  ELECTRICITY: "electricity",
  CABLE: "cable",
  EXAM_PIN: "pins",
  IDENTITY: "identity",
  WALLET_FUND: "add",
  WALLET_TRANSFER: "send",
};

function carrierOf(networkCode?: string | null): { dot: string; name: string } | null {
  const net = (networkCode || "").toUpperCase();
  if (net.includes("MTN")) return { dot: "bg-mtn", name: "MTN" };
  if (net.includes("AIRTEL")) return { dot: "bg-airtel", name: "Airtel" };
  if (net.includes("GLO")) return { dot: "bg-glo", name: "Glo" };
  if (net.includes("9MOBILE") || net.includes("ETISALAT")) return { dot: "bg-ninemobile", name: "9mobile" };
  return null;
}

/** The service's picture, with a small carrier square for data and airtime orders. */
export function ServiceTile({
  service,
  networkCode,
}: {
  service: string;
  networkCode?: string | null;
}) {
  const carrier = carrierOf(networkCode);
  const label = [carrier?.name, formatServiceLabel(service)].filter(Boolean).join(" ");
  return (
    <span title={label} className="relative inline-grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-well text-ink">
      <Glyph name={SERVICE_GLYPHS[service] || "wallet"} size={19} cut="var(--well)" />
      <span className="sr-only">{label}</span>
      {carrier ? (
        <span aria-hidden className={cn("absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-[3px] ring-2 ring-card", carrier.dot)} />
      ) : null}
    </span>
  );
}

/** Compact search / filter field, for use inside a white tile. */
export const FIELD_SEARCH_CLASS =
  "h-11 w-full min-w-0 rounded-control border border-transparent bg-well px-3 text-base text-ink placeholder:text-ink/65 focus:border-forest focus:bg-card focus:outline-none focus:ring-1 focus:ring-forest-line lg:h-10 lg:text-sm";
