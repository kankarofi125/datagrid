"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AdminSpreadChart,
  InlineSparkline,
  ServiceMicroBadge,
  UptimeSparkBars,
  type DailySpreadPoint,
} from "@/components/admin/AdminSpreadChart";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { useRealtimeRefresh } from "@/hooks/useRealtime";
import type { AdminRailSummary } from "@/lib/admin-telemetry";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";

type OverviewAnalytics = {
  windowDays: number;
  gmv: number;
  revenue: number;
  netProfit?: number;
  cost: number;
  marginPct?: number;
  avgOrder?: number;
  avgProfitPerOrder?: number;
  todaySales?: number;
  todayCost?: number;
  todayProfit?: number;
  todayOrders?: number;
  orders: number;
  failed: number;
  successRate: number;
  users: number;
  agents: number;
  openDisputes?: number;
  gmvDeltaPct?: number;
  profitDeltaPct?: number;
  byService: Record<
    string,
    { count: number; gmv: number; cost?: number; profit?: number; marginPct?: number }
  >;
  daily?: DailySpreadPoint[];
  railSummary?: AdminRailSummary;
  recent: {
    orderRef: string;
    service: string;
    status: string;
    amount: number;
    cost?: number | null;
    profit?: number | null;
    networkCode?: string | null;
    planLabel?: string | null;
    wholesaler?: string | null;
    phone: string | null;
    createdAt: string;
  }[];
};

const SERVICE_BAR_COLORS: Record<string, { bar: string; dot: string; label: string }> = {
  DATA: { bar: "bg-[#22c55e]", dot: "bg-[#22c55e]", label: "Data" },
  ELECTRICITY: { bar: "bg-[#f2a63d]", dot: "bg-[#f2a63d]", label: "Power" },
  CABLE: { bar: "bg-[#38bdf8]", dot: "bg-[#38bdf8]", label: "Cable" },
  AIRTIME: { bar: "bg-[#a7f3d0]", dot: "bg-[#a7f3d0]", label: "Airtime" },
  EXAM_PIN: { bar: "bg-[#c084fc]", dot: "bg-[#c084fc]", label: "Pins" },
};

function maskPhoneShort(raw: string | null): string {
  if (!raw) return "—";
  if (raw.length <= 8) return raw;
  return `${raw.slice(0, 4)}…${raw.slice(-4)}`;
}

export default function AdminOverviewPage() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<OverviewAnalytics | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState<string>("ALL");

  const load = useCallback(
    (silent = false) => {
      if (!silent) setRefreshing(true);
      setLoadError(false);
      fetch(`/api/admin/analytics?days=${days}`, { cache: "no-store" })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then(setData)
        .catch(() => setLoadError(true))
        .finally(() => setRefreshing(false));
    },
    [days]
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() => load(false));
    return () => cancelAnimationFrame(frame);
  }, [load]);

  useRealtimeRefresh("admin:ops", () => load(true), [
    "tx:delivered",
    "invalidate",
  ]);

  const serviceBreakdown = useMemo(() => {
    if (!data?.byService) return [];
    const entries = Object.entries(data.byService)
      .map(([service, stats]) => ({
        service,
        profit: Math.max(0, stats.profit ?? 0),
        gmv: stats.gmv,
        count: stats.count,
      }))
      .sort((a, b) => (b.profit || b.gmv) - (a.profit || a.gmv));
    const totalBasis = entries.reduce(
      (sum, e) => sum + (e.profit > 0 ? e.profit : e.gmv),
      0
    );
    return entries.slice(0, 4).map((e) => {
      const value = e.profit > 0 ? e.profit : e.gmv;
      const pct = totalBasis > 0 ? Math.round((value / totalBasis) * 100) : 0;
      const meta = SERVICE_BAR_COLORS[e.service] || {
        bar: "bg-white/40",
        dot: "bg-white/60",
        label: formatServiceLabel(e.service),
      };
      return { ...e, pct, ...meta };
    });
  }, [data]);

  const filteredRecent = useMemo(() => {
    const rows = data?.recent || [];
    if (ledgerFilter === "ALL") return rows.slice(0, 10);
    return rows.filter((r) => r.service === ledgerFilter).slice(0, 10);
  }, [data, ledgerFilter]);

  function exportCsv() {
    if (!data) return;
    const headers = [
      "Order Ref",
      "Service",
      "Plan",
      "Recipient",
      "Rail",
      "Customer Paid (NGN)",
      "Provider Cost (NGN)",
      "Net Profit (NGN)",
      "Status",
      "Created At",
    ];
    const lines = [
      headers.join(","),
      ...data.recent.map((r) =>
        [
          r.orderRef,
          r.service,
          `"${(r.planLabel || "").replace(/"/g, '""')}"`,
          r.phone || "",
          (r.wholesaler || "").toUpperCase(),
          r.amount,
          r.cost ?? "",
          r.profit ?? "",
          r.status,
          r.createdAt,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `datagrid-erp-overview-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loadError && !data) {
    return (
      <LoadFailure
        title="Overview could not load"
        message="Unable to load live ERP telemetry. Please retry."
        onRetry={() => load(false)}
      />
    );
  }

  if (!data) {
    return <SkeletonPage variant="admin" />;
  }

  const netProfit = data.netProfit ?? data.revenue;
  const marginPct = data.marginPct ?? (data.gmv > 0 ? (netProfit / data.gmv) * 100 : 0);
  const costSharePct = data.gmv > 0 ? (data.cost / data.gmv) * 100 : 0;
  const profitDelta = data.profitDeltaPct ?? 0;
  const gmvDelta = data.gmvDeltaPct ?? 0;
  const daily = data.daily || [];
  const salesSpark = daily.slice(-10).map((d) => d.gmv);
  const costSpark = daily.slice(-10).map((d) => d.cost);
  const profitSpark = daily.slice(-10).map((d) => d.revenue);
  const rails = data.railSummary?.rails || [];
  const totalFloatNgn = data.railSummary?.totalFloatNgn ?? 0;
  const avgDailyOrders = days > 0 ? data.orders / days : 0;
  const todayOrders = data.todayOrders ?? 0;
  const todayFillPct =
    avgDailyOrders > 0
      ? Math.min(100, Math.max(10, Math.round((todayOrders / avgDailyOrders) * 100)))
      : todayOrders > 0
        ? 100
        : 8;

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* Compact Workspace Controls Strip (range switcher + export + refresh) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Reporting window"
          className="inline-flex rounded-xl border border-line bg-white p-0.5 shadow-2xs"
        >
          {([7, 30, 90] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => setDays(d)}
              className={cn(
                "font-mono-num rounded-[10px] px-3 py-1.5 text-[11px] font-semibold transition-all",
                days === d
                  ? "bg-[#062419] text-white shadow-xs"
                  : "text-ink/55 hover:text-ink"
              )}
            >
              {d}D
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => load(false)}
            disabled={refreshing}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink/70 transition hover:border-green/35 hover:text-green disabled:opacity-50"
          >
            <svg
              className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink/75 transition hover:border-green/35 hover:text-green"
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* ── Row 1: Asymmetric Bento Hero (Radiant Forest-Green Net Profit + 3 Telemetry Cards) ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Featured Subtle Radiant-Green Net Profit Card */}
        <section className="erp-hero-card relative overflow-hidden rounded-[22px] p-5 text-paper lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-amber">
                NET PROFIT · YOUR SPREAD ({days}D)
              </p>
              <span className="font-mono-num rounded-full border border-[#34d399]/30 bg-[#168653]/30 px-2.5 py-0.5 text-[10px] font-semibold text-[#6ee7b7]">
                {marginPct.toFixed(1)}% margin
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <BalanceAmount
                  amount={netProfit}
                  className="text-[2rem] font-semibold tracking-tight text-white sm:text-[2.25rem]"
                />
                <span
                  className={cn(
                    "font-mono-num inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                    profitDelta >= 0
                      ? "bg-[#168653]/35 text-[#6ee7b7]"
                      : "bg-danger/30 text-red-200"
                  )}
                >
                  {profitDelta >= 0 ? "↗ +" : "↘ "}
                  {profitDelta.toFixed(1)}%
                </span>
              </div>
              <InlineSparkline
                values={profitSpark}
                tone="bright"
                className="sm:hidden"
              />
            </div>

            {/* Segmented Profit Composition Bar */}
            {serviceBreakdown.length > 0 ? (
              <div className="mt-4">
                <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                  {serviceBreakdown.map((seg) => (
                    <div
                      key={seg.service}
                      className={cn("h-full transition-all", seg.bar)}
                      style={{ width: `${Math.max(4, seg.pct)}%` }}
                      title={`${seg.label}: ${seg.pct}%`}
                    />
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-paper/72">
                  {serviceBreakdown.map((seg) => (
                    <span key={seg.service} className="inline-flex items-center gap-1.5">
                      <span className={cn("h-1.5 w-1.5 rounded-full", seg.dot)} />
                      <span>
                        {seg.label} {seg.pct}%
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Mobile 3-col hairline footer vs Desktop 2-stat hairline footer */}
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/12 pt-3.5 lg:hidden">
            <div>
              <p className="text-[10px] text-paper/55">Sales</p>
              <p className="font-mono-num mt-0.5 text-[13px] font-semibold text-white tabular-nums">
                {formatNaira(data.gmv, { compact: true })}
              </p>
            </div>
            <div className="border-l border-white/12 pl-2.5">
              <p className="text-[10px] text-paper/55">Cost</p>
              <p className="font-mono-num mt-0.5 text-[13px] font-semibold text-white tabular-nums">
                {formatNaira(data.cost, { compact: true })}
              </p>
            </div>
            <div className="border-l border-white/12 pl-2.5">
              <p className="text-[10px] text-paper/55">Today</p>
              <p className="font-mono-num mt-0.5 text-[13px] font-semibold text-[#4ade80] tabular-nums">
                +{formatNaira(data.todayProfit ?? 0, { compact: true })}
              </p>
            </div>
          </div>

          <div className="mt-4 hidden items-center justify-between gap-3 border-t border-white/12 pt-3.5 text-xs text-paper/75 lg:flex">
            <span className="font-mono-num">
              Today (WAT):{" "}
              <strong className="font-semibold text-[#4ade80]">
                +{formatNaira(data.todayProfit ?? 0, { compact: true })}
              </strong>
            </span>
            <span className="font-mono-num">
              Avg / order:{" "}
              <strong className="font-semibold text-white">
                +{formatNaira(data.avgProfitPerOrder ?? 0, { compact: true })}
              </strong>
            </span>
          </div>
        </section>

        {/* Mobile Quick Telemetry Pill Strip */}
        <div className="no-scrollbar -mx-3.5 flex gap-2 overflow-x-auto px-3.5 lg:hidden">
          <span className="font-mono-num inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[11px] font-semibold text-ink shadow-2xs">
            <span className="h-2 w-2 rounded-full bg-green" />
            {data.successRate.toFixed(1)}% Success
          </span>
          <Link
            href="/admin/disputes"
            className="font-mono-num inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[11px] font-semibold text-ink shadow-2xs"
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                (data.openDisputes ?? 0) > 0 ? "bg-amber" : "bg-green"
              )}
            />
            {data.openDisputes ?? 0} Disputes
          </Link>
          <span className="font-mono-num inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[11px] font-semibold text-ink shadow-2xs">
            {todayOrders} Today
          </span>
          <span className="font-mono-num inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[11px] font-semibold text-green shadow-2xs">
            +{formatNaira(data.avgProfitPerOrder ?? 0, { compact: true })} Avg
          </span>
        </div>

        {/* Desktop 3-Card Bento Stack */}
        <div className="hidden gap-4 lg:col-span-7 lg:grid lg:grid-cols-2">
          {/* Card A: Customer Sales */}
          <div className="erp-card flex flex-col justify-between p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/48">
                Customer Sales (GMV)
              </p>
              <span
                className={cn(
                  "font-mono-num rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  gmvDelta >= 0
                    ? "bg-green/10 text-green"
                    : "bg-danger/10 text-danger"
                )}
              >
                {gmvDelta >= 0 ? "+" : ""}
                {gmvDelta.toFixed(1)}%
              </span>
            </div>
            <div className="mt-2 flex items-end justify-between gap-3">
              <div>
                <p className="font-mono-num text-[24px] font-semibold tracking-tight text-ink tabular-nums">
                  {formatNaira(data.gmv, { compact: true })}
                </p>
                <p className="mt-1 text-[11.5px] text-ink/50">
                  {data.orders.toLocaleString("en-NG")} delivered ·{" "}
                  {data.successRate.toFixed(1)}% success
                </p>
              </div>
              <InlineSparkline values={salesSpark} tone="emerald" />
            </div>
          </div>

          {/* Card B: Provider Cost */}
          <div className="erp-card flex flex-col justify-between p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/48">
                Provider Cost
              </p>
              <span className="font-mono-num rounded-full bg-ink/[0.06] px-2 py-0.5 text-[10px] font-semibold text-ink/60">
                {costSharePct.toFixed(1)}% of sales
              </span>
            </div>
            <div className="mt-2 flex items-end justify-between gap-3">
              <div>
                <p className="font-mono-num text-[24px] font-semibold tracking-tight text-ink tabular-nums">
                  {formatNaira(data.cost, { compact: true })}
                </p>
                <p className="mt-1 text-[11.5px] text-ink/50">
                  Lowest-cost auto-routing active
                </p>
              </div>
              <InlineSparkline values={costSpark} tone="slate" />
            </div>
          </div>

          {/* Card C: Today's Volume (full width across bottom of 7-col stack) */}
          <div className="erp-card col-span-2 flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/48">
                  Today&apos;s Volume (WAT)
                </p>
                {(data.openDisputes ?? 0) > 0 ? (
                  <Link
                    href="/admin/disputes"
                    className="font-mono-num rounded-full bg-amber/18 px-2 py-0.5 text-[10px] font-semibold text-amber-ink hover:bg-amber/28"
                  >
                    {data.openDisputes} open disputes
                  </Link>
                ) : null}
              </div>
              <p className="font-mono-num mt-1 text-[22px] font-semibold tracking-tight text-ink tabular-nums">
                {todayOrders.toLocaleString("en-NG")} orders
              </p>
              <p className="mt-0.5 text-[12px] text-ink/52">
                {formatNaira(data.todaySales ?? 0, { compact: true })} gross ·{" "}
                <span className="font-semibold text-green">
                  +{formatNaira(data.todayProfit ?? 0, { compact: true })} net
                </span>{" "}
                · {data.users.toLocaleString("en-NG")} customers ({data.agents} agents)
              </p>
            </div>
            <div className="w-full sm:w-44">
              <div className="flex items-center justify-between text-[10px] font-semibold text-ink/50">
                <span>Daily pace</span>
                <span className="font-mono-num text-green">{todayFillPct}%</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-ink/[0.07]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#168653] to-[#34d399]"
                  style={{ width: `${todayFillPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Row 2: Interactive Cashflow & Spread Chart (8 cols) + Live VTU Provider Rails (4 cols) ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <AdminSpreadChart daily={daily} />
        </div>

        {/* VTU Provider Rails Telemetry */}
        <section className="erp-card flex flex-col justify-between p-4 sm:p-5 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
                  VTU Provider Rails
                </h3>
                <p className="font-mono-num mt-0.5 text-[10.5px] text-ink/48">
                  {formatNaira(totalFloatNgn, { compact: true })} total float
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono-num hidden rounded-full bg-green/10 px-2 py-0.5 text-[10px] font-semibold text-green sm:inline-block">
                  Auto-Route ON
                </span>
                <Link
                  href="/admin/providers"
                  className="text-xs font-semibold text-green hover:underline"
                >
                  Manage →
                </Link>
              </div>
            </div>

            {rails.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-line p-5 text-center text-xs text-ink/50">
                No cached provider telemetry yet.{" "}
                <Link
                  href="/admin/providers"
                  className="font-semibold text-green hover:underline"
                >
                  Run live health probe →
                </Link>
              </div>
            ) : (
              <ul className="mt-3.5 divide-y divide-line">
                {rails.slice(0, 5).map((rail) => (
                  <li
                    key={rail.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "h-2 w-2 shrink-0 rounded-full",
                            rail.status === "HEALTHY"
                              ? "bg-green"
                              : rail.status === "DEGRADED"
                                ? "bg-danger"
                                : "bg-amber"
                          )}
                        />
                        <p className="truncate text-[13px] font-semibold text-ink">
                          {rail.label}
                        </p>
                        <span
                          className={cn(
                            "font-mono-num shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase",
                            rail.role === "PRIMARY"
                              ? "bg-green/12 text-green"
                              : rail.role === "BACKUP"
                                ? "bg-amber/18 text-amber-ink"
                                : "bg-ink/[0.06] text-ink/55"
                          )}
                        >
                          {rail.role}
                        </span>
                      </div>
                      <p className="font-mono-num mt-0.5 truncate text-[10px] text-ink/48">
                        {rail.latencyMs != null ? `${rail.latencyMs}ms` : rail.status.toLowerCase()}
                        {rail.planCount > 0 ? ` · ${rail.planCount} plans` : ` · ${rail.domains.join(", ")}`}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="hidden sm:inline-flex">
                        <UptimeSparkBars status={rail.status} count={8} />
                      </span>
                      <p className="font-mono-num min-w-[68px] text-right text-[13px] font-semibold text-ink tabular-nums">
                        {rail.balanceNgn != null
                          ? formatNaira(rail.balanceNgn, { compact: true })
                          : "—"}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[11px] text-ink/50">
            <span className="font-mono-num">
              {data.railSummary?.totalPlansCached ?? 0} cached plans
            </span>
            <Link
              href="/admin/analytics"
              className="font-semibold text-green hover:underline"
            >
              Deep P&amp;L analytics →
            </Link>
          </div>
        </section>
      </div>

      {/* ── Row 3: Live Order & Spread Ledger ── */}
      <section className="erp-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line px-4 py-3.5 sm:px-5">
          <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
            Live Order &amp; Spread Ledger
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl border border-line bg-[#f4f3ee] p-0.5">
              {(
                [
                  ["ALL", "All"],
                  ["DATA", "Data"],
                  ["ELECTRICITY", "Power"],
                  ["CABLE", "Cable"],
                  ["AIRTIME", "Airtime"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setLedgerFilter(key)}
                  className={cn(
                    "rounded-[9px] px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    ledgerFilter === key
                      ? "bg-white text-ink shadow-2xs"
                      : "text-ink/55 hover:text-ink"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <Link
              href="/admin/transactions"
              className="text-xs font-semibold text-green hover:underline"
            >
              View all →
            </Link>
          </div>
        </div>

        {/* Mobile stacked order cards */}
        <ul className="divide-y divide-line md:hidden">
          {filteredRecent.length === 0 ? (
            <li className="px-4 py-8 text-center text-xs text-ink/50">
              No matching orders in this category yet.
            </li>
          ) : (
            filteredRecent.map((t) => (
              <li key={t.orderRef}>
                <Link
                  href={`/admin/transactions/${t.orderRef}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#f9f8f4]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ServiceMicroBadge
                      service={t.service}
                      networkCode={t.networkCode}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-ink">
                        {t.planLabel || formatServiceLabel(t.service)}
                      </p>
                      <p className="font-mono-num mt-0.5 truncate text-[10px] text-ink/48">
                        {(t.wholesaler || t.service).toUpperCase()} ·{" "}
                        {maskPhoneShort(t.phone)}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono-num text-[13px] font-semibold text-ink tabular-nums">
                      {formatNaira(t.amount, { compact: true })}
                    </p>
                    {t.profit != null ? (
                      <span
                        className={cn(
                          "font-mono-num mt-0.5 inline-block rounded-full px-1.5 py-px text-[10px] font-semibold tabular-nums",
                          t.profit >= 0
                            ? "bg-green/10 text-green"
                            : "bg-danger/10 text-danger"
                        )}
                      >
                        {t.profit >= 0 ? "+" : "−"}
                        {formatNaira(Math.abs(t.profit), { compact: true })}
                      </span>
                    ) : (
                      <div className="mt-0.5">
                        <StatusBadge status={t.status} size="xs" />
                      </div>
                    )}
                  </div>
                </Link>
              </li>
            ))
          )}
        </ul>

        {/* Desktop executive ledger table */}
        <div
          role="region"
          aria-label="Live order and spread ledger"
          tabIndex={0}
          className="hidden overflow-x-auto md:block"
        >
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-[#faf9f6]">
                {[
                  "ORDER REF",
                  "SERVICE & PLAN",
                  "RECIPIENT",
                  "RAIL",
                  "CUSTOMER PAID",
                  "PROVIDER COST",
                  "NET SPREAD",
                  "STATUS",
                ].map((h, idx) => (
                  <th
                    key={h}
                    scope="col"
                    className={cn(
                      "font-mono-num px-4 py-2.5 text-[10px] font-semibold tracking-wider text-ink/45",
                      idx >= 4 && idx <= 6 && "text-right"
                    )}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredRecent.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-xs text-ink/50"
                  >
                    No matching orders in this category yet.
                  </td>
                </tr>
              ) : (
                filteredRecent.map((t) => (
                  <tr
                    key={t.orderRef}
                    className="transition-colors hover:bg-[#f9f8f4]"
                  >
                    <th scope="row" className="px-4 py-3 font-normal">
                      <Link
                        href={`/admin/transactions/${t.orderRef}`}
                        className="font-mono-num text-xs font-semibold text-[#0a2e22] hover:text-green hover:underline"
                      >
                        {t.orderRef}
                      </Link>
                    </th>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2 font-medium text-ink">
                        <ServiceMicroBadge
                          service={t.service}
                          networkCode={t.networkCode}
                        />
                        <span className="truncate max-w-[210px]">
                          {t.planLabel || formatServiceLabel(t.service)}
                        </span>
                      </span>
                    </td>
                    <td className="font-mono-num px-4 py-3 text-xs text-ink/65">
                      {t.phone || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono-num rounded-md bg-ink/[0.05] px-2 py-0.5 text-[10px] font-semibold uppercase text-ink/65">
                        {t.wholesaler || "DIRECT"}
                      </span>
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right font-semibold text-ink tabular-nums">
                      {formatNaira(t.amount)}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-xs text-ink/60 tabular-nums">
                      {t.cost != null ? formatNaira(t.cost) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {t.profit != null ? (
                        <span
                          className={cn(
                            "font-mono-num inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                            t.profit > 0
                              ? "bg-green/10 text-green"
                              : t.profit < 0
                                ? "bg-danger/10 text-danger"
                                : "bg-ink/[0.05] text-ink/50"
                          )}
                        >
                          {t.profit >= 0 ? "+" : "−"}
                          {formatNaira(Math.abs(t.profit))}
                        </span>
                      ) : (
                        <span className="font-mono-num text-xs text-ink/35">
                          —
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={t.status} size="xs" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
