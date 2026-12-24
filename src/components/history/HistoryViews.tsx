"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatNaira } from "@/lib/money";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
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
    <div className="mx-auto max-w-[1320px] px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9">
      {/* The app shell shows the visible page title. */}
      <h1 className="sr-only">Activity and receipts</h1>
      <RefreshWhenEnded orders={rows} />

      {rows.length > 0 && (
        <div className="rise mb-4 space-y-3">
          <search className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
            <div className="relative min-w-0 flex-1 lg:min-w-64">
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/45"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or reference"
                aria-label="Search transactions"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-12 w-full rounded-control border border-line-strong bg-card pl-11 pr-12 text-base text-ink outline-none placeholder:text-ink/45 focus:border-forest focus:ring-[3px] focus:ring-moss-light/40 lg:h-11 lg:text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-0.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-control text-ink/60 hover:text-ink"
                >
                  <Icon name="x" size={16} />
                </button>
              )}
            </div>

            {/* Desktop controls */}
            <div className="segmented hidden lg:inline-flex" role="group" aria-label="Filter by status">
              {visibleStatuses.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  aria-pressed={statusFilter === st}
                >
                  {statusFilterLabel(st)}
                  <span className="num text-ink/60">{statusCounts[st] || 0}</span>
                </button>
              ))}
            </div>
            {services.length > 2 && (
              <div className="relative hidden lg:block">
                <select
                  value={serviceFilter}
                  onChange={(e) => setServiceFilter(e.target.value)}
                  aria-label="Filter by type"
                  className="h-11 appearance-none rounded-control border border-line-strong bg-card pl-3.5 pr-10 text-sm font-medium text-ink outline-none focus:border-forest focus:ring-[3px] focus:ring-moss-light/40"
                >
                  {services.map((svc) => (
                    <option key={svc} value={svc}>
                      {serviceName(svc)}
                    </option>
                  ))}
                </select>
                <Icon
                  name="chevron-down"
                  size={16}
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink/60"
                />
              </div>
            )}

            {/* Mobile chips */}
            <div
              className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-5 sm:px-5 lg:hidden"
              role="group"
              aria-label="Filter by status"
            >
              {visibleStatuses.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  aria-pressed={statusFilter === st}
                  className="chip"
                >
                  {statusFilterLabel(st)}
                  <span className="num">{statusCounts[st] || 0}</span>
                </button>
              ))}
            </div>
            {services.length > 2 && (
              <div
                className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-5 sm:px-5 lg:hidden"
                role="group"
                aria-label="Filter by type"
              >
                {services.map((svc) => (
                  <button
                    key={svc}
                    type="button"
                    onClick={() => setServiceFilter(svc)}
                    aria-pressed={serviceFilter === svc}
                    className="chip"
                  >
                    {serviceName(svc)}
                  </button>
                ))}
              </div>
            )}
          </search>

          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink/65" role="status">
            <span>
              <span className="num font-semibold text-ink">{filtered.length}</span> shown from your
              latest 50
            </span>
            <span>
              Money in{" "}
              <span className="num font-semibold text-success">
                {formatNaira(totals.moneyIn, { compact: true })}
              </span>
            </span>
            <span>
              Money out{" "}
              <span className="num font-semibold text-ink">
                {formatNaira(totals.moneyOut, { compact: true })}
              </span>
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="-my-3 min-h-11 font-semibold text-brand hover:text-brand-hover lg:-my-1 lg:min-h-6"
              >
                Clear filters
              </button>
            )}
          </p>
        </div>
      )}

      {filtered.length === 0 ? (
        <div key={view} className="surface rise flex flex-col items-center px-6 py-12 text-center [--i:1]">
          <span className="icon-tile">
            <Icon name={rows.length === 0 ? "receipt" : "search"} />
          </span>
          <p className="mt-3 text-sm font-semibold text-ink">
            {rows.length === 0 ? "No transactions yet" : "No matching transactions"}
          </p>
          <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-ink/65">
            {rows.length === 0
              ? "Your receipts and delivery statuses appear here after your first order."
              : "Try a different name, number or reference, or change the filters."}
          </p>
          {hasActiveFilters ? (
            <Button variant="ghost" className="mt-4" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : (
            <ButtonLink href="/services?service=data" variant="secondary" className="mt-4">
              Buy data or airtime
            </ButtonLink>
          )}
        </div>
      ) : (
        <>
          {/* Mobile list */}
          <div key={view} className="surface overflow-hidden lg:hidden">
            {groups.map((group, index) => (
              <section key={group.key} aria-label={group.label}>
                <h2
                  {...entrance(group.rows[0]!).props}
                  className={cn(
                    entrance(group.rows[0]!).rise,
                    "bg-well px-4 py-2 text-xs font-medium text-ink/65",
                    index > 0 && "border-t border-line"
                  )}
                >
                  {group.label}
                </h2>
                <ul>
                  {group.rows.map((t) => (
                    <li key={t.id} className={entrance(t).rise} {...entrance(t).props}>
                      <Link href={`/history/${t.orderRef}`} className="list-row border-t border-line">
                        <RowTile row={t} />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 text-sm font-medium text-ink">{rowTitle(t)}</span>
                          <span className="num block truncate text-xs text-ink/60">
                            {lagosTime(t.createdAt)} · {txSubtitle(t)}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <Amount row={t} />
                          {t.status !== "DELIVERED" && <StatusBadge status={t.status} size="xs" />}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          {/* Desktop table */}
          <div
            key={`table-${view}`}
            role="region"
            aria-label="Transaction history table"
            tabIndex={0}
            className="surface hidden overflow-x-auto lg:block"
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col" className="!pl-5">Transaction</th>
                  <th scope="col" className="hidden xl:table-cell">Reference</th>
                  <th scope="col">Time</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="amount !pr-5">Amount</th>
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group.key}>
                  <tr className={entrance(group.rows[0]!).rise} {...entrance(group.rows[0]!).props}>
                    <th scope="rowgroup" colSpan={5} className="!h-8 border-y border-line !pl-5">
                      {group.label}
                    </th>
                  </tr>
                  {group.rows.map((t) => (
                    <tr key={t.id} className={cn("relative", entrance(t).rise)} {...entrance(t).props}>
                      <td className="!pl-5">
                        <div className="flex items-center gap-3">
                          <RowTile row={t} />
                          <div className="min-w-0">
                            {/* The stretched link makes the whole row open the receipt. */}
                            <Link
                              href={`/history/${t.orderRef}`}
                              className="block max-w-64 truncate text-sm font-medium text-ink after:absolute after:inset-0 hover:text-brand"
                            >
                              {rowTitle(t)}
                            </Link>
                            <span className="num block text-xs text-ink/60">{txSubtitle(t)}</span>
                          </div>
                        </div>
                      </td>
                      <td className="num hidden whitespace-nowrap text-ink/65 xl:table-cell">
                        {t.orderRef}
                      </td>
                      <td className="num text-ink/65">{lagosTime(t.createdAt)}</td>
                      <td>
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="amount !pr-5">
                        <Amount row={t} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </>
      )}
    </div>
  );
}
