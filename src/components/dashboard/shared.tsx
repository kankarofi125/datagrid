"use client";

import Link from "next/link";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ButtonLink } from "@/components/ui/Button";
import {
  buildSparklineSvg,
  carrierDotClass,
  formatShortTxTime,
  isCreditTx,
  txIcon,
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
    <div className="flex min-h-8 items-center justify-between gap-3">
      <Tag className="text-[15px] font-semibold tracking-[-0.015em] text-ink">{children}</Tag>
      {href && (
        <Link
          href={href}
          className="-my-2 inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold text-brand hover:text-brand-hover"
        >
          {linkLabel}
          <Icon name="chevron-right" size={16} />
        </Link>
      )}
    </div>
  );
}

export function TxTile({ tx }: { tx: DashboardTx }) {
  const dot = carrierDotClass(tx.networkCode);
  return (
    <span
      className={cn(
        "icon-tile relative",
        isCreditTx(tx) && "bg-success-soft text-success"
      )}
    >
      <Icon name={txIcon(tx)} size={18} />
      {dot && (
        <span
          aria-hidden
          className={cn("absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-card", dot)}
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
        "num whitespace-nowrap text-right text-sm font-semibold",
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
    <Link href={`/history/${tx.orderRef}`} className={cn("list-row", wide ? "px-6" : "px-4")}>
      <TxTile tx={tx} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink">{txTitle(tx)}</span>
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
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="icon-tile">
        <Icon name="receipt" />
      </span>
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-ink/65">{body}</p>
      <ButtonLink href="/services?service=data" variant="secondary" className="mt-4">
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

/** Month-to-date spend, split and running total, plus network status. */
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
  const spark = buildSparklineSvg(spend.sparkline, 320, 64);
  const down = networks.filter((n) => n.status !== "OPERATIONAL");

  return (
    <section className="surface rise p-5 lg:p-6" style={step(order)} data-reveal>
      <CardTitle href="/analytics" linkLabel="Analytics">
        Spent this month
      </CardTitle>
      <p className="num mt-2 text-[28px] font-bold leading-tight tracking-[-0.02em] text-ink">
        {formatNaira(spend.monthlyTotal, { compact: true })}
      </p>

      {spent ? (
        <>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-well">
            {/* Two layers: ScrollReveal skips an element that `.grow-x` has at zero width. */}
            <div className="h-full origin-left" data-reveal="line-x">
            <div className="grow-x flex h-full gap-0.5">
                {SPEND_PARTS.map(
                  (part) =>
                    spend[part.key] > 0 && (
                      <span
                        key={part.key}
                        className={cn("h-full", part.color)}
                        style={{ width: `${spend[part.key]}%` }}
                      />
                    )
                )}
              </div>
            </div>
          </div>
          <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink/65">
            {SPEND_PARTS.map((part) => (
              <li key={part.key} className="inline-flex items-center gap-1.5">
                <span aria-hidden className={cn("h-2 w-2 rounded-full", part.color)} />
                {part.label}
                <span className="num font-semibold text-ink">{spend[part.key]}%</span>
              </li>
            ))}
          </ul>

          <div className="relative mt-4 h-16 text-chart-1">
            <svg
              viewBox="0 0 320 64"
              preserveAspectRatio="none"
              className="grow-y absolute inset-0 h-full w-full origin-bottom"
              data-reveal="line-y"
              aria-hidden
            >
              <path d={spark.area} fill="currentColor" fillOpacity="0.1" />
              <path
                d={spark.line}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="absolute inset-0" aria-hidden>
              {spend.sparkline.map((value, index) => (
                <span
                  key={index}
                  className="group absolute inset-y-0 -translate-x-1/2"
                  style={{
                    left: `${(index / (spend.sparkline.length - 1)) * 100}%`,
                    width: `${100 / (spend.sparkline.length - 1)}%`,
                  }}
                >
                  <span className="absolute inset-y-0 left-1/2 hidden w-px bg-line-strong group-hover:block" />
                  <span
                    className={cn(
                      "num pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg bg-navy px-2 py-1 text-xs font-semibold text-white group-hover:block",
                      index > spend.sparkline.length / 2 ? "right-1/2" : "left-1/2"
                    )}
                  >
                    {formatNaira(value, { compact: true })}
                  </span>
                </span>
              ))}
            </div>
          </div>
          <p className="mt-1 text-[11px] text-ink/60">Running total</p>
        </>
      ) : (
        <p className="mt-2 text-[13px] leading-relaxed text-ink/65">
          Nothing spent yet. Your purchases this month will add up here.
        </p>
      )}

      {/* Status is set by hand in admin, so only a reported problem is shown, never an "all working" claim. */}
      {down.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-warning">
            <Icon name="alert" size={14} />
            {down.map((n) => n.name).join(", ")} may be slow
          </p>
        </div>
      )}
    </section>
  );
}
