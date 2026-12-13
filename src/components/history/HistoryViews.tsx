"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatNaira } from "@/lib/money";
import { formatNigeriaShort } from "@/lib/time";
import { Reveal } from "@/components/motion/Reveal";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/cn";

export type HistoryRow = {
  id: string;
  orderRef: string;
  service: string;
  status: string;
  amount: number;
  phone: string | null;
  createdAt: string;
};

const STATUS_FILTERS = ["ALL", "DELIVERED", "PROCESSING", "FAILED", "REFUNDED"] as const;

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
        formatServiceLabel(row.service).toLowerCase().includes(q)
      );
    });
  }, [rows, query, statusFilter, serviceFilter]);

  const deliveredVolume = useMemo(
    () =>
      filtered
        .filter((r) => r.status === "DELIVERED")
        .reduce((sum, r) => sum + r.amount, 0),
    [filtered]
  );

  const hasActiveFilters =
    Boolean(query.trim()) || statusFilter !== "ALL" || serviceFilter !== "ALL";

  function clearFilters() {
    setQuery("");
    setStatusFilter("ALL");
    setServiceFilter("ALL");
  }

  const filterBar = rows.length > 0 && (
    <div className="space-y-3">
      <search className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <svg
            viewBox="0 0 20 20"
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40"
            fill="none"
            aria-hidden
          >
            <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.7" />
            <path
              d="m13.5 13.5 3.5 3.5"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reference, phone, or service…"
            aria-label="Search transactions"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-16 text-sm text-ink outline-none transition placeholder:text-ink/38 focus:border-green focus:ring-2 focus:ring-green/15"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md bg-ink/[0.06] px-2 py-0.5 font-mono-num text-[10px] font-semibold text-ink/60 hover:bg-ink/10 hover:text-ink"
            >
              Clear
            </button>
          )}
        </div>
        {services.length > 2 && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {services.map((svc) => (
              <button
                key={svc}
                type="button"
                onClick={() => setServiceFilter(svc)}
                aria-pressed={serviceFilter === svc}
                className={cn(
                  "pressable shrink-0 rounded-xl border px-3 py-2 font-mono-num text-[10px] font-semibold uppercase tracking-wider transition",
                  serviceFilter === svc
                    ? "border-green-deep bg-green-deep text-paper"
                    : "border-line bg-white text-ink/60 hover:border-green/35 hover:text-ink"
                )}
              >
                {svc === "ALL" ? "All types" : formatServiceLabel(svc)}
              </button>
            ))}
          </div>
        )}
      </search>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter by status"
        >
          {STATUS_FILTERS.map((st) => {
            const count = statusCounts[st] || 0;
            if (st !== "ALL" && count === 0) return null;
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                aria-pressed={active}
                className={cn(
                  "pressable inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-wider transition",
                  active
                    ? "border-green bg-green text-white"
                    : "border-line bg-white text-ink/68 hover:border-green/40"
                )}
              >
                <span>{st === "ALL" ? "All" : st}</span>
                <span
                  className={cn(
                    "tabular-nums",
                    active ? "text-white/80" : "text-ink/40"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink/50 tabular-nums">
          {filtered.length} shown · Delivered{" "}
          <strong className="text-green">
            {formatNaira(deliveredVolume, { compact: true })}
          </strong>
        </p>
      </div>
    </div>
  );

  const emptyState = (
    <div className="surface px-4 py-10 text-center">
      <p className="text-sm font-semibold text-ink/75">
        {rows.length === 0
          ? "No transactions yet."
          : "No matching transactions."}
      </p>
      <p className="mt-1 text-xs text-ink/50">
        {rows.length === 0
          ? "Your receipts and delivery statuses will appear here after your first order."
          : "Try adjusting your search or status filter."}
      </p>
      {hasActiveFilters ? (
        <button
          type="button"
          onClick={clearFilters}
          className="mt-3 rounded-lg border border-green/25 bg-green/8 px-3 py-1.5 text-xs font-semibold text-green hover:bg-green/12"
        >
          Clear filters
        </button>
      ) : (
        <Link
          href="/services?service=data"
          className="mt-3 inline-flex rounded-lg bg-green px-3.5 py-2 text-xs font-semibold text-white"
        >
          Buy data or airtime →
        </Link>
      )}
    </div>
  );

  return (
    <>
      <MobileOnly>
        <div className="space-y-4 px-3.5 py-4 pb-6">
          <div>
            <p className="font-mono-num text-[10px] font-semibold tracking-[0.16em] text-green">
              LEDGER
            </p>
            <h1 className="font-display mt-0.5 text-2xl leading-none text-ink">
              HISTORY.
            </h1>
          </div>

          {filterBar}

          {filtered.length === 0 ? (
            emptyState
          ) : (
            <ul className="surface divide-y divide-line overflow-hidden">
              {filtered.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/history/${t.orderRef}`}
                    className="flex min-h-[64px] items-center justify-between gap-3 px-3.5 py-3 transition hover:bg-paper/70"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-[13px] font-semibold leading-tight text-ink">
                          {formatServiceLabel(t.service)}
                        </p>
                        <StatusBadge status={t.status} size="xs" />
                      </div>
                      <p className="font-mono-num mt-1 truncate text-[11px] text-ink/58">
                        {t.phone ? `${t.phone} · ` : ""}
                        {formatNigeriaShort(t.createdAt)}
                      </p>
                      <p className="font-mono-num mt-0.5 truncate text-[10px] text-ink/46">
                        {t.orderRef}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono-num text-[13px] font-semibold tabular-nums text-green">
                        {formatNaira(t.amount, { compact: true })}
                      </p>
                      <p className="font-mono-num mt-0.5 text-[10px] text-ink/30" aria-hidden>
                        →
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </MobileOnly>

      <DesktopOnly>
        <div className="space-y-5 px-8 py-7 xl:px-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono-num text-[10px] font-semibold tracking-[0.16em] text-green">
                LEDGER
              </p>
              <h1 className="font-display mt-1 text-3xl leading-none text-ink">
                HISTORY.
              </h1>
            </div>
            <Link
              href="/services?service=data"
              className="pressable inline-flex h-10 items-center rounded-xl bg-green px-4 text-sm font-semibold text-white shadow-[0_8px_18px_-12px_rgba(22,134,83,.8)]"
            >
              + New purchase
            </Link>
          </div>

          {filterBar}

          {filtered.length === 0 ? (
            <Reveal delay={60}>{emptyState}</Reveal>
          ) : (
            <Reveal delay={60}>
              <div
                role="region"
                aria-label="Transaction history table"
                tabIndex={0}
                className="surface overflow-x-auto"
              >
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-ink/[0.025]">
                      {["ORDER", "SERVICE", "RECIPIENT", "STATUS", "AMOUNT", "WHEN"].map(
                        (h) => (
                          <th
                            key={h}
                            scope="col"
                            className="font-mono-num px-4 py-3 text-[10px] font-semibold tracking-[0.12em] text-ink/50"
                          >
                            {h}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((t) => (
                      <tr
                        key={t.id}
                        className="border-b border-line transition last:border-0 hover:bg-paper/65"
                      >
                        <td className="px-4 py-3">
                          <Link
                            href={`/history/${t.orderRef}`}
                            className="font-mono-num text-xs font-semibold text-green hover:underline"
                          >
                            {t.orderRef}
                          </Link>
                        </td>
                        <td className="px-4 py-3 font-semibold text-ink">
                          {formatServiceLabel(t.service)}
                        </td>
                        <td className="font-mono-num px-4 py-3 text-xs text-ink/65">
                          {t.phone || "—"}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="font-mono-num px-4 py-3 text-sm font-semibold text-green tabular-nums">
                          {formatNaira(t.amount, { compact: true })}
                        </td>
                        <td className="font-mono-num px-4 py-3 text-xs text-ink/50">
                          {formatNigeriaShort(t.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Reveal>
          )}
        </div>
      </DesktopOnly>
    </>
  );
}
