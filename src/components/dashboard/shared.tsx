"use client";

import Link from "next/link";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Glyph } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ButtonLink } from "@/components/ui/Button";
import type { ServicePlace } from "@/components/layout/places";
import {
  carrierDotClass,
  formatShortTxTime,
  isCreditTx,
  txGlyph,
  txSubtitle,
  txTitle,
  type DashboardNetwork,
  type DashboardSpendSummary,
  type DashboardTx,
} from "./types";
import { step } from "@/components/layout/motion";

export function CardTitle({
  children,
  href,
  linkLabel,
  as: Tag = "h2",
}: {
  children: React.ReactNode;
  href?: string;
  linkLabel?: string;
  as?: "h2" | "h3";
}) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3">
      <Tag className="text-[17px] font-bold tracking-[-0.02em] text-ink">{children}</Tag>
      {href && (
        <Link
          href={href}
          aria-label={linkLabel}
          title={linkLabel}
          className="pressable -mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-well text-ink hover:bg-well-2"
        >
          <Icon name="arrow-up-right" size={18} strokeWidth={2.1} />
        </Link>
      )}
    </div>
  );
}

/** A service as a square: the picture at the top, its name at the foot. */
export function ServiceTile({ service, className }: { service: ServicePlace; className?: string }) {
  return (
    <Link
      href={service.href}
      className={cn(
        "surface surface-interactive group flex min-w-0 flex-col justify-between p-3.5 text-ink lg:p-4",
        className
      )}
    >
      <Glyph
        name={service.glyph}
        size={28}
        className="transition-transform duration-300 ease-(--ease-land) group-hover:-translate-y-0.5 group-hover:scale-110"
      />
      <span className="truncate text-[13px] font-bold lg:text-sm">{service.label}</span>
    </Link>
  );
}

export function TxTile({ tx }: { tx: DashboardTx }) {
  const network = carrierDotClass(tx.networkCode);
  return (
    <span className="icon-tile relative">
      <Glyph name={txGlyph(tx)} size={22} cut="var(--well)" />
      {network && (
        <span
          aria-hidden
          className={cn("absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-[4px] ring-2 ring-card", network)}
        />
      )}
    </span>
  );
}

export function TxAmount({ tx, className }: { tx: DashboardTx; className?: string }) {
  const credit = isCreditTx(tx);
  // Same rule as Activity: money that never left or came back is not shown as a live debit.
  const voided = tx.status === "FAILED" || tx.status === "REFUNDED";
  return (
    <span
      className={cn(
        "num whitespace-nowrap text-right text-sm font-bold",
        voided ? "text-ink/60" : credit ? "text-success" : "text-ink",
        className
      )}
    >
      {voided ? "" : credit ? "+" : "−"}
      {formatNaira(tx.amount)}
    </span>
  );
}

function statusLabel(tx: DashboardTx) {
  return tx.status === "DELIVERED" && isCreditTx(tx) ? "Settled" : undefined;
}

export function ActivityRow({ tx, wide }: { tx: DashboardTx; wide?: boolean }) {
  return (
    <Link href={`/history/${tx.orderRef}`} className={cn("list-row", wide ? "px-5" : "px-4")}>
      <TxTile tx={tx} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">{txTitle(tx)}</span>
        <span className="num block truncate text-xs text-ink/60">
          {txSubtitle(tx)}
          <span className={cn(wide && "min-[1400px]:hidden")}> · {formatShortTxTime(tx.createdAt)}</span>
        </span>
      </span>
      {wide && (
        <>
          <span className="num hidden w-28 shrink-0 text-xs text-ink/60 min-[1400px]:block">
            {formatShortTxTime(tx.createdAt)}
          </span>
          <span className="flex w-28 shrink-0">
            <StatusBadge status={tx.status} label={statusLabel(tx)} />
          </span>
        </>
      )}
      <span className="flex shrink-0 flex-col items-end gap-1">
        <TxAmount tx={tx} className={cn(wide && "w-28")} />
        {!wide && tx.status !== "DELIVERED" && <StatusBadge status={tx.status} size="xs" />}
      </span>
    </Link>
  );
}

export function ActivityEmpty({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-start gap-4 p-5 lg:p-6">
      <Glyph name="activity" size={32} className="text-ink/25" />
      <div>
        <p className="text-[15px] font-bold text-ink">{title}</p>
        <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-ink/70">{body}</p>
      </div>
      <ButtonLink href="/services?service=data" variant="secondary">
        Buy data
      </ButtonLink>
    </div>
  );
}

const SPEND_PARTS = [
  { key: "dataPct", label: "Data", color: "bg-chart-1" },
  { key: "powerPct", label: "Electricity", color: "bg-chart-2" },
  { key: "otherPct", label: "Other", color: "bg-chart-3" },
] as const;

/** Month-to-date spend: what it went on, day by day with today lit, and any network trouble. */
export function SpendCard({
  spend,
  networks,
  order,
}: {
  spend: DashboardSpendSummary;
  networks: DashboardNetwork[];
  /** Place in the page's entrance sequence. */
  order: number;
}) {
  const spent = spend.monthlyTotal > 0;
  // The line is a running total; a bar is what one step of it added.
  const bars = spend.sparkline.map((total, i) => Math.max(0, total - (spend.sparkline[i - 1] ?? 0)));
  const most = Math.max(...bars, 1);
  const down = networks.filter((n) => n.status !== "OPERATIONAL");

  return (
    <section className="surface rise p-5" style={step(order)} data-reveal>
      <CardTitle href="/analytics" linkLabel="Open insights">
        Spent this month
      </CardTitle>
      <p className="num display mt-1 text-[32px] text-ink">
        {formatNaira(spend.monthlyTotal, { compact: true })}
      </p>

      {spent ? (
        <>
          <div className="mt-5 flex h-16 items-end gap-1" aria-hidden>
            {bars.map((bar, i) => (
              <span key={i} className="flex h-full flex-1 items-end" title={formatNaira(bar, { compact: true })}>
                <span
                  data-reveal="line-y"
                  className={cn(
                    "block w-full origin-bottom rounded-[5px]",
                    i === bars.length - 1 ? "bg-brand" : bar > 0 ? "bg-forest-3" : "bg-well-2"
                  )}
                  style={{ height: `${Math.max(9, (bar / most) * 100)}%` }}
                />
              </span>
            ))}
          </div>

          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink/70">
            {SPEND_PARTS.map((part) => (
              <li key={part.key} className="inline-flex items-center gap-1.5">
                <span aria-hidden className={cn("h-2.5 w-2.5 rounded-[3px]", part.color)} />
                {part.label}
                <span className="num font-bold text-ink">{spend[part.key]}%</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-2 text-[13px] leading-relaxed text-ink/70">
          Nothing spent yet. Your purchases this month will add up here.
        </p>
      )}

      {/* Status is set by hand in admin, so only a reported problem is shown, never an "all working" claim. */}
      {down.length > 0 && (
        <p className="mt-4 flex items-center gap-2 rounded-control bg-warning-soft px-3 py-2.5 text-[13px] font-semibold text-warning">
          <Icon name="alert" size={16} />
          {down.map((n) => n.name).join(", ")} may be slow
        </p>
      )}
    </section>
  );
}
