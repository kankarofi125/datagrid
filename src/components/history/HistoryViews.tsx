"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatNaira } from "@/lib/money";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Glyph } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { PageShell } from "@/components/motion/PageChrome";
import { TxTile } from "@/components/dashboard/shared";
import {
  isCreditService,
  txSubtitle,
  txTitle,
  type DashboardTx,
} from "@/components/dashboard/types";
import { cn } from "@/lib/cn";
import { groupByDay, lagosTime } from "./day";
import { RefreshWhenEnded } from "./RefreshWhenEnded";
import { step } from "@/components/layout/motion";

export type HistoryRow = DashboardTx & {
  /** True for money received from another wallet. */
  incoming?: boolean;
};

const MOVING_ROWS = 10;
/** One line that scrolls on a phone, several lines on a computer. */
const FILTERS =
  "no-scrollbar -mx-2 flex gap-1.5 overflow-x-auto px-2 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0";
const STATUS_FILTERS = ["ALL", "DELIVERED", "PROCESSING", "FAILED", "REFUNDED"] as const;

function statusFilterLabel(status: string): string {
  return status === "ALL" ? "All" : status.charAt(0) + status.slice(1).toLowerCase();
}

function isCredit(row: HistoryRow): boolean {
  return Boolean(row.incoming) || isCreditService(row.service);
}

function rowTitle(row: HistoryRow): string {
  if (row.service !== "WALLET_TRANSFER") return txTitle(row);
  const direction = row.incoming ? "from" : "to";
  return row.customerName
    ? `Transfer ${direction} ${row.customerName}`
    : row.incoming
      ? "Transfer received"
      : "Transfer sent";
}

function RowTile({ row }: { row: HistoryRow }) {
  if (row.incoming) {
    return (
      <span className="icon-tile bg-success-soft text-success">
        <Icon name="arrow-down-left" size={18} />
      </span>
    );
  }
  return <TxTile tx={row} />;
}

function Amount({ row, className }: { row: HistoryRow; className?: string }) {
  const credit = isCredit(row);
  // Money that never left (failed) or came back (refunded) is not shown as a live debit.
  const voided = row.status === "FAILED" || row.status === "REFUNDED";
  return (
    <span
      className={cn(
        "num whitespace-nowrap text-sm font-semibold",
        voided ? "text-ink/60" : credit ? "text-success" : "text-ink",
        className
      )}
    >
      {voided ? "" : credit ? "+" : "−"}
      {formatNaira(row.amount)}
    </span>
  );
}

export function HistoryViews({ rows }: { rows: HistoryRow[] }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [serviceFilter, setServiceFilter] = useState<string>("ALL");

  const services = useMemo(() => {
    const uniq = new Set<string>();
    for (const r of rows) uniq.add(r.service);
    return ["ALL", ...Array.from(uniq)];
  }, [rows]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: rows.length };
    for (const r of rows) {
      counts[r.status] = (counts[r.status] || 0) + 1;
    }
    return counts;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== "ALL" && row.status !== statusFilter) return false;
      if (serviceFilter !== "ALL" && row.service !== serviceFilter) return false;
      if (!q) return true;
      return (
        row.orderRef.toLowerCase().includes(q) ||
        (row.phone || "").toLowerCase().includes(q) ||
        row.service.toLowerCase().includes(q) ||
        formatServiceLabel(row.service).toLowerCase().includes(q) ||
        rowTitle(row).toLowerCase().includes(q)
      );
    });
  }, [rows, query, statusFilter, serviceFilter]);

  const totals = useMemo(() => {
    let moneyIn = 0;
    let moneyOut = 0;
    for (const row of filtered) {
      if (row.status !== "DELIVERED") continue;
      if (isCredit(row)) moneyIn += row.amount;
      else moneyOut += row.amount;
    }
    return { moneyIn, moneyOut };
  }, [filtered]);

  const groups = useMemo(() => groupByDay(filtered), [filtered]);
  // A change of filter brings the list in again. Typing does not, or it would blink on every letter.
  const view = `${statusFilter}|${serviceFilter}`;
  // Only the first rows move, so a fast scroll down a long list never meets blank ones.
  const entrance = (row: HistoryRow) => {
    const index = filtered.indexOf(row);
    return index < MOVING_ROWS
      ? { rise: "rise", props: { style: step(1 + index), "data-reveal": "" } }
      : { rise: "", props: {} };
  };

  const hasActiveFilters =
    Boolean(query.trim()) || statusFilter !== "ALL" || serviceFilter !== "ALL";

  function clearFilters() {
    setQuery("");
    setStatusFilter("ALL");
    setServiceFilter("ALL");
  }

  const visibleStatuses = STATUS_FILTERS.filter(
    (st) => st === "ALL" || (statusCounts[st] || 0) > 0
  );
  const serviceName = (svc: string) => (svc === "ALL" ? "All types" : formatServiceLabel(svc));

  return (
    <PageShell>
      {/* The app shell shows the visible page title. */}
      <h1 className="sr-only">Activity and receipts</h1>
      <RefreshWhenEnded orders={rows} />

      <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-gutter", rows.length > 0 && "lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start")}>
        {rows.length > 0 && (
          <div className="rise space-y-gutter lg:sticky lg:top-[5.25rem]">
            <div className="forest-card flex items-end justify-between gap-4 p-5" role="status">
              <p>
                <span className="block text-[13px] font-semibold text-moss">Money out</span>
                <span className="display num mt-1.5 block whitespace-nowrap text-[1.875rem]">
                  {formatNaira(totals.moneyOut, { compact: true })}
                </span>
              </p>
              <p className="text-right">
                <span className="block text-[13px] font-semibold text-moss">Money in</span>
                <span className="num mt-1.5 block whitespace-nowrap text-lg font-bold text-success">
                  {formatNaira(totals.moneyIn, { compact: true })}
                </span>
              </p>
              <span className="sr-only">{filtered.length} shown from your latest 50</span>
            </div>

            <search className="surface block space-y-4 overflow-hidden p-2 lg:p-5">
              <div className="relative">
                <Icon
                  name="search"
                  size={18}
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/65"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name or reference"
                  aria-label="Search transactions"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="h-12 w-full rounded-[16px] border-2 border-transparent bg-well pl-11 pr-12 text-base text-ink outline-none placeholder:text-ink/65 focus:border-forest [&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="absolute right-0.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-control text-ink/65 hover:text-ink"
                  >
                    <Icon name="x" size={16} />
                  </button>
                )}
              </div>

              <div className={FILTERS} role="group" aria-label="Filter by status">
                {visibleStatuses.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    aria-pressed={statusFilter === st}
                    className="chip px-3.5! lg:min-h-10!"
                  >
                    {statusFilterLabel(st)}
                    <span className="num text-ink/65">{statusCounts[st] || 0}</span>
                  </button>
                ))}
              </div>
              {services.length > 2 && (
                <div className={cn(FILTERS, "max-lg:-mt-2.5")} role="group" aria-label="Filter by type">
                  {services.map((svc) => (
                    <button
                      key={svc}
                      type="button"
                      onClick={() => setServiceFilter(svc)}
                      aria-pressed={serviceFilter === svc}
                      className="chip px-3.5! lg:min-h-10!"
                    >
                      {serviceName(svc)}
                    </button>
                  ))}
                </div>
              )}
              {hasActiveFilters && (
                <Button variant="soft" size="sm" fullWidth onClick={clearFilters} className="max-lg:h-11">
                  Clear filters
                </Button>
              )}
            </search>
          </div>
        )}

        {filtered.length === 0 ? (
          <div key={view} className="surface rise flex flex-col items-start gap-5 p-6 [--i:1] lg:p-8">
            <Glyph name="activity" size={40} className="text-ink/30" />
            <div>
              <p className="display text-2xl text-ink">
                {rows.length === 0 ? "No transactions yet" : "No matching transactions"}
              </p>
              <p className="mt-2 max-w-sm text-[15px] leading-normal text-ink/72">
                {rows.length === 0
                  ? "Receipts and delivery statuses appear here after your first order."
                  : "Try a different name, number or reference, or change the filters."}
              </p>
            </div>
            {hasActiveFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <ButtonLink href="/services?service=data">Buy data or airtime</ButtonLink>
            )}
          </div>
        ) : (
          /* One tile per day. */
          <div key={view} className="space-y-gutter">
            {groups.map((group) => {
              const first = entrance(group.rows[0]!);
              return (
                <section
                  key={group.key}
                  aria-label={group.label}
                  {...first.props}
                  className={cn("surface overflow-hidden pb-1.5 pt-4 lg:pb-2 lg:pt-5", first.rise)}
                >
                  <h2 className="px-4 pb-1.5 text-[15px] font-bold tracking-[-0.01em] text-ink lg:px-6">{group.label}</h2>
                  <ul>
                    {group.rows.map((t) => (
                      <li key={t.id}>
                        <Link href={`/history/${t.orderRef}`} className="list-row px-4 lg:gap-4 lg:px-6">
                          <RowTile row={t} />
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-sm font-semibold text-ink lg:text-[15px]">{rowTitle(t)}</span>
                            <span className="num block truncate text-xs text-ink/65 lg:text-[13px]">
                              {lagosTime(t.createdAt)} · {txSubtitle(t)}
                            </span>
                          </span>
                          <span className="num hidden w-52 shrink-0 text-[13px] text-ink/65 xl:block">{t.orderRef}</span>
                          <span className="hidden w-28 shrink-0 lg:block">
                            <StatusBadge status={t.status} />
                          </span>
                          <span className="flex shrink-0 flex-col items-end gap-1 lg:w-32">
                            <Amount row={t} className="font-bold lg:text-[15px]" />
                            {t.status !== "DELIVERED" && (
                              <StatusBadge status={t.status} size="xs" className="lg:hidden" />
                            )}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </PageShell>
  );
}
