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
  networkCode?: string | null;
  createdAt: string;
};

const STATUS_FILTERS = ["ALL", "DELIVERED", "PROCESSING", "FAILED", "REFUNDED"] as const;

function rowBadge(row: HistoryRow): { label: string; bg: string; color: string } {
  if (
    row.service === "WALLET_FUND" ||
    row.service === "COMMISSION_PAYOUT" ||
    row.service === "REFUND"
  ) {
    return { label: "↙", bg: "#e6f6ee", color: "#168653" };
  }
  if (row.service === "WALLET_TRANSFER") {
    return { label: "↗", bg: "#eef2f0", color: "#0b4a33" };
  }
  if (row.service === "ELECTRICITY") {
    return { label: "⚡", bg: "#f4f3ee", color: "#0d1f18" };
  }
  if (row.service === "CABLE") {
    return { label: "TV", bg: "#f4f3ee", color: "#0d1f18" };
  }
  if (row.service === "EXAM_PIN") {
    return { label: "PIN", bg: "#f4f3ee", color: "#0d1f18" };
  }
  if (row.networkCode === "MTN") {
    return { label: "MTN", bg: "#fef3c7", color: "#92400e" };
  }
  if (row.networkCode === "AIRTEL") {
    return { label: "AIR", bg: "#fee2e2", color: "#b91c1c" };
  }
  if (row.networkCode === "GLO") {
    return { label: "GLO", bg: "#dcfce7", color: "#166534" };
  }
  if (row.networkCode === "NINEMOBILE") {
    return { label: "9M", bg: "#e6f6ee", color: "#0b4a33" };
  }
  return { label: "DG", bg: "#f4f3ee", color: "#0d1f18" };
}

function isCredit(service: string): boolean {
  return (
    service === "WALLET_FUND" ||
    service === "COMMISSION_PAYOUT" ||
    service === "REFUND"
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
            className="h-11 w-full rounded-[14px] border border-ink/[0.09] bg-white pl-10 pr-16 text-sm text-ink shadow-[0_1px_2px_rgba(6,28,20,0.03)] outline-none transition placeholder:text-ink/38 focus:border-green focus:ring-2 focus:ring-green/15"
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
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {services.map((svc) => (
              <button
                key={svc}
                type="button"
                onClick={() => setServiceFilter(svc)}
                aria-pressed={serviceFilter === svc}
                className={cn(
                  "pressable shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition",
                  serviceFilter === svc
                    ? "border-[#07291d] bg-[#07291d] text-white"
                    : "border-ink/[0.08] bg-white text-ink/62 hover:border-green/35 hover:text-ink"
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
                  "pressable inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition",
                  active
                    ? "border-green bg-green text-white"
                    : "border-ink/[0.08] bg-white text-ink/65 hover:border-green/40"
                )}
              >
                <span>
                  {st === "ALL" ? "All" : st.charAt(0) + st.slice(1).toLowerCase()}
                </span>
                <span
                  className={cn(
                    "font-num",
                    active ? "text-white/80" : "text-ink/40"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <p className="font-mono-num text-[10.5px] text-ink/50">
          {filtered.length} shown · Delivered{" "}
          <strong className="text-green">
            {formatNaira(deliveredVolume, { compact: true })}
          </strong>
        </p>
      </div>
    </div>
  );

  const emptyState = (
    <div className="app-card px-4 py-10 text-center">
      <p className="text-sm font-semibold text-ink/75">
        {rows.length === 0
          ? "No transactions yet"
          : "No matching transactions"}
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
          className="mt-3 rounded-full border border-green/25 bg-green/8 px-3.5 py-1.5 text-xs font-semibold text-green hover:bg-green/12"
        >
          Clear filters
        </button>
      ) : (
        <Link
          href="/services?service=data"
          className="mt-3 inline-flex rounded-full bg-[#07291d] px-4 py-2 text-xs font-semibold text-white"
        >
          Buy data or airtime →
        </Link>
      )}
    </div>
  );

  return (
    <>
      <MobileOnly>
        <div className="space-y-4 px-4 pb-6 pt-4 sm:px-5">
          <div>
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green">
              Activity
            </p>
            <h1 className="mt-0.5 text-[24px] font-bold leading-tight tracking-[-0.03em] text-ink">
              Transactions &amp; Receipts
            </h1>
          </div>

          {filterBar}

          {filtered.length === 0 ? (
            emptyState
          ) : (
            <ul className="app-card divide-y divide-ink/[0.07] overflow-hidden">
              {filtered.map((t) => {
                const badge = rowBadge(t);
                const credit = isCredit(t.service);
                return (
                  <li key={t.id}>
                    <Link
                      href={`/history/${t.orderRef}`}
                      className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#f5f4ef]/60"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[10.5px] font-bold"
                          style={{ backgroundColor: badge.bg, color: badge.color }}
                        >
                          {badge.label}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-[13px] font-semibold leading-tight text-ink">
                              {formatServiceLabel(t.service)}
                            </p>
                            <StatusBadge status={t.status} size="xs" />
                          </div>
                          <p className="font-mono-num mt-0.5 truncate text-[10.5px] text-ink/50">
                            {t.phone ? `${t.phone} · ` : ""}
                            {formatNigeriaShort(t.createdAt)}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={cn(
                            "font-num text-[13.5px] font-semibold tracking-[-0.02em]",
                            credit ? "text-green" : "text-ink"
                          )}
                        >
                          {credit ? "+" : "-"}
                          {formatNaira(t.amount)}
                        </p>
                        <p className="font-mono-num mt-0.5 text-[9.5px] text-ink/38">
                          Receipt →
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </MobileOnly>

      <DesktopOnly>
        <div className="space-y-5 px-7 py-6 xl:px-9">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.15em] text-green">
                Activity Ledger
              </p>
              <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.03em] text-ink">
                Activity &amp; Receipts
              </h1>
            </div>
            <Link
              href="/services?service=data"
              className="pressable inline-flex h-10 items-center rounded-[13px] bg-gradient-to-br from-[#168653] to-[#0c5837] px-4 text-sm font-semibold text-white shadow-[0_8px_18px_-10px_rgba(22,134,83,0.85)]"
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
                className="app-card overflow-x-auto"
              >
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-ink/[0.07] bg-[#f8f7f3]">
                      {["Service", "Reference", "Recipient", "Status", "When", "Amount"].map(
                        (h, idx) => (
                          <th
                            key={h}
                            scope="col"
                            className={cn(
                              "font-mono-num px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/48",
                              idx === 5 && "text-right"
                            )}
                          >
                            {h}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/[0.07]">
                    {filtered.map((t) => {
                      const badge = rowBadge(t);
                      const credit = isCredit(t.service);
                      return (
                        <tr
                          key={t.id}
                          className="transition hover:bg-[#f5f4ef]/60"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <span
                                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[10px] font-bold"
                                style={{ backgroundColor: badge.bg, color: badge.color }}
                              >
                                {badge.label}
                              </span>
                              <span className="font-semibold text-ink">
                                {formatServiceLabel(t.service)}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <Link
                              href={`/history/${t.orderRef}`}
                              className="font-mono-num text-xs font-semibold text-green hover:underline"
                            >
                              {t.orderRef}
                            </Link>
                          </td>
                          <td className="font-mono-num px-5 py-3.5 text-xs text-ink/60">
                            {t.phone || "—"}
                          </td>
                          <td className="px-5 py-3.5">
                            <StatusBadge status={t.status} />
                          </td>
                          <td className="font-mono-num px-5 py-3.5 text-xs text-ink/50">
                            {formatNigeriaShort(t.createdAt)}
                          </td>
                          <td
                            className={cn(
                              "font-num px-5 py-3.5 text-right text-sm font-semibold tracking-[-0.02em]",
                              credit ? "text-green" : "text-ink"
                            )}
                          >
                            {credit ? "+" : "-"}
                            {formatNaira(t.amount)}
                          </td>
                        </tr>
                      );
                    })}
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
