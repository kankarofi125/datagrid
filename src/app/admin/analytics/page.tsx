"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import {
  BarChart,
  DonutChart,
  LineChart,
  Sparkline,
} from "@/components/admin/charts";
import { formatNaira } from "@/lib/money";
import { formatNigeriaDateTime } from "@/lib/time";
import { cn } from "@/lib/cn";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { useRealtimeRefresh } from "@/hooks/useRealtime";
import { formatServiceLabel } from "@/components/ui/StatusBadge";

type Daily = {
  date: string;
  label: string;
  gmv: number;
  cost: number;
  orders: number;
  failed: number;
  revenue: number;
};

type BreakdownRow = {
  count: number;
  gmv: number;
  cost: number;
  profit: number;
  marginPct: number;
};

type ProfitTx = {
  orderRef: string;
  service: string;
  networkCode: string | null;
  planLabel: string;
  recipient: string | null;
  wholesaler: string;
  customerPaid: number;
  providerCost: number;
  profit: number;
  marginPct: number;
  costMissing: boolean;
  createdAt: string;
};

type Analytics = {
  windowDays: number;
  gmv: number;
  grossSpread?: number;
  referralCommissions?: number;
  todayCommissions?: number;
  revenue: number;
  netProfit: number;
  cost: number;
  marginPct: number;
  avgOrder: number;
  avgProfitPerOrder: number;
  todaySales: number;
  todayCost: number;
  todayProfit: number;
  todayOrders: number;
  walletFunding: number;
  walletFundingCount: number;
  orders: number;
  failed: number;
  successRate: number;
  users: number;
  agents: number;
  newUsers: number;
  gmvDeltaPct: number;
  profitDeltaPct: number;
  byService: Record<string, BreakdownRow>;
  byProvider: Record<string, BreakdownRow>;
  byNetwork: Record<string, { count: number; gmv: number; cost: number; profit: number }>;
  byStatus: Record<string, number>;
  daily: Daily[];
  profitTransactions: ProfitTx[];
};

const SERVICE_FILTERS = [
  "ALL",
  "DATA",
  "AIRTIME",
  "ELECTRICITY",
  "CABLE",
  "EXAM_PIN",
  "IDENTITY",
] as const;

type ChartMetric = "profit" | "sales" | "orders" | "failed";

function formatSignedNaira(amount: number, compact = false): string {
  const prefix = amount > 0 ? "+" : amount < 0 ? "−" : "";
  return `${prefix}${formatNaira(Math.abs(amount), { compact })}`;
}

function formatDelta(delta: number): string {
  if (!Number.isFinite(delta) || delta === 0) return "Flat vs prior";
  return `${delta > 0 ? "+" : ""}${delta.toFixed(1)}% vs prior`;
}

function wholesalerLabel(code: string): string {
  const map: Record<string, string> = {
    alrahuz: "Alrahuz",
    gladtidings: "Gladtidings",
    gsubz: "Gsubz",
    peyflex: "Peyflex",
    easyaccess: "Easy Access",
    vtpass: "VTpass",
    clubkonnect: "ClubKonnect",
    prembly: "Prembly",
    router_data: "Router Engine",
    direct: "Direct",
  };
  return map[code.toLowerCase()] || code.toUpperCase();
}

export default function AdminAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Analytics | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [chartTab, setChartTab] = useState<ChartMetric>("profit");
  const [serviceFilter, setServiceFilter] = useState<string>("ALL");
  const [txQuery, setTxQuery] = useState("");

  const load = useCallback(() => {
    setLoadError(false);
    fetch(`/api/admin/analytics?days=${days}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(setData)
      .catch(() => setLoadError(true));
  }, [days]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setData(null);
      load();
    });
    return () => cancelAnimationFrame(frame);
  }, [load]);

  useRealtimeRefresh("admin:ops", load, ["tx:delivered", "invalidate"]);

  const profitSeries = useMemo(
    () => (data?.daily || []).map((d) => ({ label: d.label, value: d.revenue })),
    [data]
  );
  const salesSeries = useMemo(
    () => (data?.daily || []).map((d) => ({ label: d.label, value: d.gmv })),
    [data]
  );
  const orderSeries = useMemo(
    () => (data?.daily || []).map((d) => ({ label: d.label, value: d.orders })),
    [data]
  );
  const failSeries = useMemo(
    () => (data?.daily || []).map((d) => ({ label: d.label, value: d.failed })),
    [data]
  );

  const serviceRows = useMemo(
    () =>
      Object.entries(data?.byService || {})
        .map(([service, stats]) => ({ service, ...stats }))
        .sort((a, b) => b.profit - a.profit || b.gmv - a.gmv),
    [data]
  );

  const providerRows = useMemo(
    () =>
      Object.entries(data?.byProvider || {})
        .map(([provider, stats]) => ({ provider, ...stats }))
        .sort((a, b) => b.profit - a.profit || b.gmv - a.gmv),
    [data]
  );

  const statusDonut = useMemo(
    () =>
      Object.entries(data?.byStatus || {}).map(([label, value]) => ({
        label,
        value,
      })),
    [data]
  );

  const filteredTransactions = useMemo(() => {
    const rows = data?.profitTransactions || [];
    const q = txQuery.trim().toLowerCase();
    return rows.filter((tx) => {
      if (serviceFilter !== "ALL" && tx.service !== serviceFilter) return false;
      if (!q) return true;
      return (
        tx.orderRef.toLowerCase().includes(q) ||
        tx.planLabel.toLowerCase().includes(q) ||
        tx.wholesaler.toLowerCase().includes(q) ||
        (tx.recipient || "").toLowerCase().includes(q)
      );
    });
  }, [data, serviceFilter, txQuery]);

  const filteredTotals = useMemo(() => {
    let sales = 0;
    let cost = 0;
    let profit = 0;
    for (const tx of filteredTransactions) {
      sales += tx.customerPaid;
      cost += tx.providerCost;
      profit += tx.profit;
    }
    return {
      sales: Math.round(sales * 100) / 100,
      cost: Math.round(cost * 100) / 100,
      profit: Math.round(profit * 100) / 100,
    };
  }, [filteredTransactions]);

  if (loadError && !data) {
    return (
      <LoadFailure
        title="Analytics could not load"
        message="Check your session or connection and retry."
        onRetry={load}
      />
    );
  }

  if (!data) {
    return <SkeletonPage variant="adminAnalytics" />;
  }

  const costPctOfSales = data.gmv > 0 ? (data.cost / data.gmv) * 100 : 0;
  const profitBarWidth = Math.min(100, Math.max(0, data.marginPct));
  const costBarWidth = Math.min(100, Math.max(0, 100 - profitBarWidth));

  return (
    <div className="space-y-4 lg:space-y-5">
      <AdminPageHeader
        description={`${data.windowDays}-day VTU revenue, provider cost spread, and per-transaction profit ledger.`}
        actions={
          <div
            role="group"
            aria-label="Analytics window"
            className="inline-flex gap-0.5 rounded-xl border border-line bg-white p-0.5 shadow-2xs"
          >
            {[7, 14, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={days === d}
                onClick={() => setDays(d)}
                className={cn(
                  "font-mono-num min-h-9 rounded-[10px] px-3 py-1.5 text-xs font-semibold transition-all lg:text-[13px]",
                  days === d
                    ? "bg-[#062419] text-white shadow-xs"
                    : "text-ink/58 hover:text-ink"
                )}
              >
                {d}D
              </button>
            ))}
          </div>
        }
      />

      {/* Primary 4 Revenue & Spread Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4">
        {/* Card 1: Net Profit (Your Spread) */}
        <div className="erp-hero-card relative flex flex-col justify-between overflow-hidden rounded-[20px] p-3.5 text-white sm:p-5 lg:rounded-[22px]">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono-num truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-[#f2a63d] lg:text-[11px]">
                Net Profit · {days}D
              </p>
              <p className="mt-0.5 hidden truncate text-[11px] text-white/65 sm:block">
                {(data.referralCommissions ?? 0) > 0
                  ? `Spread minus ${formatNaira(data.referralCommissions ?? 0, { compact: true })} referrals`
                  : "After provider cost & referral payouts"}
              </p>
            </div>
            <span className="font-mono-num shrink-0 rounded-full border border-emerald-400/28 bg-emerald-400/16 px-2 py-0.5 text-[10px] font-semibold text-[#86efac]">
              {data.marginPct.toFixed(1)}%
            </span>
          </div>
          <p
            title={formatSignedNaira(data.netProfit)}
            className="font-num mt-2.5 truncate text-[19px] font-bold leading-none tracking-[-0.04em] text-white sm:mt-3 sm:text-2xl xl:text-[23px] 2xl:text-[27px]"
          >
            <span className="sm:hidden">{formatSignedNaira(data.netProfit, true)}</span>
            <span className="hidden sm:inline">{formatSignedNaira(data.netProfit)}</span>
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-white/12 pt-2 text-[11px] sm:mt-3 sm:pt-2.5">
            <span className="font-mono-num truncate text-white/75">
              {formatDelta(data.profitDeltaPct)}
            </span>
            <span className="font-num truncate font-semibold text-[#86efac]">
              {formatSignedNaira(data.avgProfitPerOrder, true)}/tx
            </span>
          </div>
        </div>

        {/* Card 2: Customer Sales (GMV) */}
        <div className="surface flex flex-col justify-between p-3.5 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono-num truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/52 lg:text-[11px]">
                Sales (GMV)
              </p>
              <p className="mt-0.5 hidden truncate text-[11px] text-ink/48 sm:block">
                Delivered VTU orders only
              </p>
            </div>
            {salesSeries.some((p) => p.value > 0) && (
              <Sparkline
                values={salesSeries.map((p) => p.value)}
                color="#008751"
                className="hidden sm:block"
              />
            )}
          </div>
          <p
            title={formatNaira(data.gmv)}
            className="font-num mt-2.5 truncate text-[19px] font-bold leading-none tracking-[-0.04em] text-ink sm:mt-3 sm:text-2xl xl:text-[23px] 2xl:text-[27px]"
          >
            <span className="sm:hidden">{formatNaira(data.gmv, { compact: true })}</span>
            <span className="hidden sm:inline">{formatNaira(data.gmv)}</span>
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-line/70 pt-2 text-[11px] sm:mt-3 sm:pt-2.5">
            <span className="font-mono-num truncate text-green">
              {formatDelta(data.gmvDeltaPct)}
            </span>
            <span className="font-mono-num truncate text-ink/58">
              {data.orders.toLocaleString("en-NG")} tx
            </span>
          </div>
        </div>

        {/* Card 3: Provider Wholesale Cost */}
        <div className="surface flex flex-col justify-between p-3.5 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono-num truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/52 lg:text-[11px]">
                Provider Cost
              </p>
              <p className="mt-0.5 hidden truncate text-[11px] text-ink/48 sm:block">
                Paid to upstream wholesalers
              </p>
            </div>
            <span className="font-mono-num shrink-0 rounded-full border border-line bg-paper px-2 py-0.5 text-[10px] font-semibold text-ink/65">
              {costPctOfSales.toFixed(1)}%
            </span>
          </div>
          <p
            title={formatNaira(data.cost)}
            className="font-num mt-2.5 truncate text-[19px] font-bold leading-none tracking-[-0.04em] text-ink sm:mt-3 sm:text-2xl xl:text-[23px] 2xl:text-[27px]"
          >
            <span className="sm:hidden">{formatNaira(data.cost, { compact: true })}</span>
            <span className="hidden sm:inline">{formatNaira(data.cost)}</span>
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-line/70 pt-2 text-[11px] sm:mt-3 sm:pt-2.5">
            <span className="font-mono-num truncate text-ink/58">
              Avg {formatNaira(data.avgOrder, { compact: true })}
            </span>
            <span className="font-mono-num truncate text-ink/58">
              {providerRows.length} rail{providerRows.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        {/* Card 4: Today's Profit (WAT) */}
        <div className="flex flex-col justify-between rounded-[20px] border border-green/25 bg-green/[0.06] p-3.5 shadow-[0_10px_28px_-24px_rgba(14,33,26,.2)] sm:p-5 lg:rounded-[22px]">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono-num truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-green-deep lg:text-[11px]">
                Today&apos;s Profit
              </p>
              <p className="mt-0.5 hidden truncate text-[11px] text-ink/58 sm:block">
                Live spread earned today (WAT)
              </p>
            </div>
            <span className="font-mono-num shrink-0 rounded-full bg-green/15 px-2 py-0.5 text-[10px] font-bold text-green-deep">
              {data.todayOrders} tx
            </span>
          </div>
          <p
            title={formatSignedNaira(data.todayProfit)}
            className="font-num mt-2.5 truncate text-[19px] font-bold leading-none tracking-[-0.04em] text-green-deep sm:mt-3 sm:text-2xl xl:text-[23px] 2xl:text-[27px]"
          >
            <span className="sm:hidden">{formatSignedNaira(data.todayProfit, true)}</span>
            <span className="hidden sm:inline">{formatSignedNaira(data.todayProfit)}</span>
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-green/15 pt-2 text-[11px] sm:mt-3 sm:pt-2.5">
            <span className="font-mono-num truncate text-ink/65">
              Sales {formatNaira(data.todaySales, { compact: true })}
            </span>
            <span className="font-mono-num truncate text-ink/58">
              Cost {formatNaira(data.todayCost, { compact: true })}
            </span>
          </div>
        </div>
      </div>

      {/* Glanceable Revenue Spread Equation Bar */}
      <section className="surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs lg:text-[13px]">
          <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            REVENUE EQUATION ({days}D DELIVERED VTU)
          </p>
          <p className="font-mono-num text-xs text-ink/78 tabular-nums lg:text-[13px]">
            <strong>{formatNaira(data.gmv, { compact: true })}</strong>{" "}
            <span className="text-ink/48">sales</span> −{" "}
            <strong>{formatNaira(data.cost, { compact: true })}</strong>{" "}
            <span className="text-ink/48">cost</span> ={" "}
            <strong className={data.netProfit >= 0 ? "text-green" : "text-danger"}>
              {formatSignedNaira(data.netProfit, true)}
            </strong>{" "}
            <span className="text-ink/55">({data.marginPct.toFixed(1)}%)</span>
          </p>
        </div>
        <div
          className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-ink/[0.07]"
          role="img"
          aria-label={`Provider cost ${costPctOfSales.toFixed(1)}%, net profit ${data.marginPct.toFixed(1)}%`}
        >
          {data.gmv > 0 && (
            <>
              <div
                className="h-full bg-ink/25 transition-all"
                style={{ width: `${costBarWidth}%` }}
                title={`Provider cost: ${formatNaira(data.cost)}`}
              />
              <div
                className="h-full bg-green transition-all"
                style={{ width: `${profitBarWidth}%` }}
                title={`Your profit: ${formatNaira(data.netProfit)}`}
              />
            </>
          )}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] text-ink/58 lg:text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-ink/25" aria-hidden />
              Provider Cost ({costPctOfSales.toFixed(1)}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-green" aria-hidden />
              Your Net Profit ({data.marginPct.toFixed(1)}%)
            </span>
          </div>
          <span className="font-mono-num text-[11px] text-ink/50">
            Wallet deposits ({formatNaira(data.walletFunding, { compact: true })}) excluded from profit
          </span>
        </div>
      </section>

      {/* Secondary Operational Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
        <CompactStat
          label="SUCCESS RATE"
          value={`${data.successRate.toFixed(1)}%`}
          hint={`${data.failed} failed / refunded`}
          tone={data.successRate >= 95 ? "green" : "paper"}
        />
        <CompactStat
          label="WALLET DEPOSITS"
          value={formatNaira(data.walletFunding, { compact: true })}
          hint={`${data.walletFundingCount} funding inflows`}
          tone="paper"
        />
        <CompactStat
          label="CUSTOMERS"
          value={data.users.toLocaleString("en-NG")}
          hint={`+${data.newUsers} new · ${data.agents} agents`}
          tone="paper"
        />
        <CompactStat
          label="FAILED / REFUNDED"
          value={String(data.failed)}
          hint="Auto-refunded to wallet"
          tone={data.failed > 0 ? "danger" : "paper"}
        />
      </div>

      {/* Main Interactive Trend Chart + Status Split */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="surface p-4 sm:p-5 lg:col-span-8">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="font-mono-num text-[11px] font-semibold tracking-[0.12em] text-ink/52">
                DAILY PERFORMANCE TREND
              </p>
              <p className="mt-0.5 text-xs text-ink/58 lg:text-[13px]">
                {chartTab === "profit" && "Daily net profit earned (sales − provider cost)"}
                {chartTab === "sales" && "Daily customer sales volume (delivered VTU)"}
                {chartTab === "orders" && "Daily delivered VTU transaction count"}
                {chartTab === "failed" && "Daily failed or refunded VTU attempts"}
              </p>
            </div>
            <div
              className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-paper p-0.5"
              role="tablist"
              aria-label="Chart metric"
            >
              {(
                [
                  ["profit", "Profit"],
                  ["sales", "Sales"],
                  ["orders", "Orders"],
                  ["failed", "Failed"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={chartTab === id}
                  onClick={() => setChartTab(id)}
                  className={cn(
                    "font-mono-num min-h-9 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition",
                    chartTab === id
                      ? "bg-green-deep text-paper"
                      : "text-ink/58 hover:text-ink"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {chartTab === "profit" && (
            <LineChart
              series={profitSeries}
              heightClassName="h-[195px] sm:h-[220px] lg:h-[255px]"
              color="#008751"
              valuePrefix="₦"
            />
          )}
          {chartTab === "sales" && (
            <LineChart
              series={salesSeries}
              heightClassName="h-[195px] sm:h-[220px] lg:h-[255px]"
              color="#D97706"
              valuePrefix="₦"
            />
          )}
          {chartTab === "orders" && (
            <BarChart
              series={orderSeries}
              heightClassName="h-[195px] sm:h-[220px] lg:h-[255px]"
              color="#008751"
            />
          )}
          {chartTab === "failed" && (
            <LineChart
              series={failSeries}
              heightClassName="h-[195px] sm:h-[220px] lg:h-[255px]"
              color="#E5484D"
              fill
            />
          )}
        </section>

        <section className="surface flex flex-col justify-between p-4 sm:p-5 lg:col-span-4">
          <div className="mb-3">
            <p className="font-mono-num text-[11px] font-semibold tracking-[0.12em] text-ink/52">
              ORDER STATUS SPLIT
            </p>
            <p className="mt-0.5 text-xs text-ink/58 lg:text-[13px]">VTU orders in {days}D window</p>
          </div>
          <DonutChart
            series={statusDonut}
            size={156}
            centerLabel="VTU TX"
            centerValue={String(
              Object.values(data.byStatus).reduce((a, b) => a + b, 0)
            )}
          />
        </section>
      </div>

      {/* Profit Breakdown by Service & by Wholesaler */}
      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownCard
          title="PROFIT BY SERVICE"
          subtitle="What you earned on each product line"
          rows={serviceRows.map((r) => ({
            key: r.service,
            label: formatServiceLabel(r.service),
            count: r.count,
            gmv: r.gmv,
            cost: r.cost,
            profit: r.profit,
            marginPct: r.marginPct,
          }))}
          emptyLabel="No delivered VTU orders in this window yet."
        />
        <BreakdownCard
          title="PROFIT BY PROVIDER"
          subtitle="Spread earned per upstream wholesaler"
          rows={providerRows.map((r) => ({
            key: r.provider,
            label: wholesalerLabel(r.provider),
            count: r.count,
            gmv: r.gmv,
            cost: r.cost,
            profit: r.profit,
            marginPct: r.marginPct,
          }))}
          emptyLabel="No delivered provider transactions yet."
        />
      </div>

      {/* Per-Transaction Profit Ledger */}
      <section className="surface p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2
              id="tx-profit-heading"
              className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/65 lg:text-xs"
            >
              PER-TRANSACTION PROFIT BREAKDOWN
            </h2>
            <p className="mt-0.5 text-xs text-ink/55 lg:text-[13px]">
              Exact difference between customer payment and provider cost on every delivered order
            </p>
          </div>
          <input
            type="search"
            value={txQuery}
            onChange={(e) => setTxQuery(e.target.value)}
            placeholder="Filter ref, phone, plan, provider…"
            aria-label="Filter transactions by reference, phone, plan, or provider"
            className="h-10 w-full rounded-xl border border-line bg-paper px-3 text-base text-ink placeholder:text-ink/40 focus:border-green focus:outline-none sm:w-72 lg:w-80 lg:text-[13px]"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-line/70 pb-3">
          <div className="no-scrollbar flex max-w-full flex-nowrap gap-1.5 overflow-x-auto sm:flex-wrap">
            {SERVICE_FILTERS.map((svc) => (
              <button
                key={svc}
                type="button"
                aria-pressed={serviceFilter === svc}
                onClick={() => setServiceFilter(svc)}
                className={cn(
                  "font-mono-num min-h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-[11px] font-semibold transition lg:text-xs",
                  serviceFilter === svc
                    ? "bg-green-deep text-paper"
                    : "bg-ink/[0.05] text-ink/65 hover:bg-ink/10"
                )}
              >
                {svc === "ALL" ? "All services" : formatServiceLabel(svc)}
              </button>
            ))}
          </div>
          <p className="font-mono-num text-[11px] text-ink/62 tabular-nums lg:text-xs">
            {filteredTransactions.length} tx · Paid{" "}
            <strong>{formatNaira(filteredTotals.sales, { compact: true })}</strong> · Cost{" "}
            <strong>{formatNaira(filteredTotals.cost, { compact: true })}</strong> · Profit{" "}
            <strong
              className={
                filteredTotals.profit >= 0 ? "text-green" : "text-danger"
              }
            >
              {formatSignedNaira(filteredTotals.profit, true)}
            </strong>
          </p>
        </div>

        {filteredTransactions.length === 0 ? (
          <p className="py-10 text-center text-sm text-ink/50">
            No matching delivered VTU transactions in this window.
          </p>
        ) : (
          <>
            {/* Mobile & tablet stacked profit cards */}
            <ul className="divide-y divide-line lg:hidden">
              {filteredTransactions.map((tx) => (
                <li key={tx.orderRef} className="py-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/transactions/${tx.orderRef}`}
                        className="block truncate text-sm font-semibold text-ink hover:text-green"
                      >
                        {tx.planLabel}
                      </Link>
                      <p className="font-mono-num mt-0.5 truncate text-[11px] text-ink/55">
                        {tx.recipient ? `${tx.recipient} · ` : ""}
                        {wholesalerLabel(tx.wholesaler)} ·{" "}
                        {formatNigeriaDateTime(tx.createdAt)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className={cn(
                          "font-mono-num inline-block rounded-full px-2 py-0.5 text-xs font-bold tabular-nums",
                          tx.profit > 0
                            ? "bg-green/12 text-green-deep"
                            : tx.profit < 0
                              ? "bg-danger/10 text-danger"
                              : "bg-ink/[0.06] text-ink/60"
                        )}
                      >
                        {formatSignedNaira(tx.profit, true)}
                      </span>
                      <p className="font-mono-num mt-0.5 text-[10px] text-ink/50">
                        {tx.marginPct.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                  <div className="font-mono-num mt-2 grid grid-cols-3 gap-2 rounded-xl bg-paper px-3 py-2 text-[11px] tabular-nums">
                    <div className="min-w-0">
                      <span className="block text-[10px] text-ink/48">PAID</span>
                      <span className="block truncate font-semibold text-ink">
                        {formatNaira(tx.customerPaid, { compact: true })}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] text-ink/48">PROVIDER</span>
                      <span className="block truncate text-ink/75">
                        {formatNaira(tx.providerCost, { compact: true })}
                      </span>
                    </div>
                    <div className="min-w-0 text-right">
                      <span className="block text-[10px] text-ink/48">REF</span>
                      <span className="block truncate text-ink/62">
                        {tx.orderRef.slice(-8)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop accessible sticky-header table */}
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="tx-profit-heading"
              className="hidden max-h-[540px] overflow-auto lg:block"
            >
              <table className="w-full min-w-[780px] border-separate border-spacing-0 text-left text-xs xl:text-[13px]">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="font-mono-num text-[11px] uppercase tracking-wider text-ink/52">
                    <th className="whitespace-nowrap border-b border-line py-2.5 pr-3 font-semibold">
                      Order / Time
                    </th>
                    <th className="whitespace-nowrap border-b border-line py-2.5 pr-3 font-semibold">
                      Product &amp; Recipient
                    </th>
                    <th className="whitespace-nowrap border-b border-line py-2.5 pr-3 font-semibold">
                      Provider
                    </th>
                    <th className="whitespace-nowrap border-b border-line py-2.5 pr-3 text-right font-semibold">
                      Customer Paid
                    </th>
                    <th className="whitespace-nowrap border-b border-line py-2.5 pr-3 text-right font-semibold">
                      Provider Cost
                    </th>
                    <th className="whitespace-nowrap border-b border-line py-2.5 text-right font-semibold">
                      Your Profit
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.map((tx) => (
                    <tr
                      key={tx.orderRef}
                      className="transition hover:bg-paper/75"
                    >
                      <th
                        scope="row"
                        className="whitespace-nowrap border-b border-line/65 py-3 pr-3 font-normal"
                      >
                        <Link
                          href={`/admin/transactions/${tx.orderRef}`}
                          className="font-mono-num font-semibold text-ink hover:text-green hover:underline"
                        >
                          {tx.orderRef}
                        </Link>
                        <span className="font-mono-num block text-[11px] text-ink/48">
                          {formatNigeriaDateTime(tx.createdAt)}
                        </span>
                      </th>
                      <td className="border-b border-line/65 py-3 pr-3">
                        <span className="block font-semibold text-ink">
                          {tx.planLabel}
                        </span>
                        <span className="font-mono-num text-[11px] text-ink/52">
                          {formatServiceLabel(tx.service)}
                          {tx.recipient ? ` · ${tx.recipient}` : ""}
                        </span>
                      </td>
                      <td className="whitespace-nowrap border-b border-line/65 py-3 pr-3">
                        <span className="font-mono-num inline-flex rounded-md border border-line bg-paper px-2 py-0.5 text-[11px] font-semibold text-ink/75">
                          {wholesalerLabel(tx.wholesaler)}
                        </span>
                      </td>
                      <td className="font-mono-num whitespace-nowrap border-b border-line/65 py-3 pr-3 text-right font-semibold tabular-nums text-ink">
                        {formatNaira(tx.customerPaid)}
                      </td>
                      <td className="font-mono-num whitespace-nowrap border-b border-line/65 py-3 pr-3 text-right tabular-nums text-ink/70">
                        {formatNaira(tx.providerCost)}
                      </td>
                      <td className="font-mono-num whitespace-nowrap border-b border-line/65 py-3 text-right tabular-nums">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-bold",
                            tx.profit > 0
                              ? "bg-green/12 text-green-deep"
                              : tx.profit < 0
                                ? "bg-danger/10 text-danger"
                                : "bg-ink/[0.06] text-ink/60"
                          )}
                        >
                          {formatSignedNaira(tx.profit)}
                          <span className="text-[11px] font-medium opacity-75">
                            {tx.marginPct.toFixed(1)}%
                          </span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function CompactStat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: "paper" | "green" | "danger";
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-3.5 sm:p-4",
        tone === "paper" && "border-line bg-white",
        tone === "green" && "border-green/25 bg-green/[0.05]",
        tone === "danger" && "border-danger/25 bg-danger/[0.05]"
      )}
    >
      <p className="font-mono-num text-[10px] font-semibold tracking-wider text-ink/52 lg:text-[11px]">
        {label}
      </p>
      <p
        className={cn(
          "font-mono-num mt-1 truncate text-lg font-bold tabular-nums lg:text-xl",
          tone === "green" && "text-green-deep",
          tone === "danger" && "text-danger",
          tone === "paper" && "text-ink"
        )}
      >
        {value}
      </p>
      <p className="mt-0.5 truncate text-[11px] text-ink/55 lg:text-xs">{hint}</p>
    </div>
  );
}

function BreakdownCard({
  title,
  subtitle,
  rows,
  emptyLabel,
}: {
  title: string;
  subtitle: string;
  rows: Array<{
    key: string;
    label: string;
    count: number;
    gmv: number;
    cost: number;
    profit: number;
    marginPct: number;
  }>;
  emptyLabel: string;
}) {
  return (
    <section className="surface p-4 sm:p-5">
      <div className="mb-3">
        <h2 className="font-mono-num text-[11px] font-semibold tracking-[0.12em] text-ink/55">
          {title}
        </h2>
        <p className="mt-0.5 text-xs text-ink/55 lg:text-[13px]">{subtitle}</p>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-ink/50">{emptyLabel}</p>
      ) : (
        <div
          role="region"
          aria-label={title}
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[440px] text-left text-xs lg:text-[13px]">
            <thead>
              <tr className="font-mono-num border-b border-line text-[10px] text-ink/50 lg:text-[11px]">
                <th className="whitespace-nowrap py-2 pr-2 font-semibold">NAME</th>
                <th className="whitespace-nowrap py-2 pr-2 text-right font-semibold">TX</th>
                <th className="whitespace-nowrap py-2 pr-2 text-right font-semibold">SALES</th>
                <th className="whitespace-nowrap py-2 pr-2 text-right font-semibold">COST</th>
                <th className="whitespace-nowrap py-2 text-right font-semibold">PROFIT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/65">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="whitespace-nowrap py-2.5 pr-2 font-semibold text-ink">{r.label}</td>
                  <td className="font-mono-num whitespace-nowrap py-2.5 pr-2 text-right text-ink/65 tabular-nums">
                    {r.count}
                  </td>
                  <td className="font-mono-num whitespace-nowrap py-2.5 pr-2 text-right text-ink/80 tabular-nums">
                    {formatNaira(r.gmv, { compact: true })}
                  </td>
                  <td className="font-mono-num whitespace-nowrap py-2.5 pr-2 text-right text-ink/65 tabular-nums">
                    {formatNaira(r.cost, { compact: true })}
                  </td>
                  <td className="font-mono-num whitespace-nowrap py-2.5 text-right font-bold tabular-nums">
                    <span
                      className={
                        r.profit > 0
                          ? "text-green-deep"
                          : r.profit < 0
                            ? "text-danger"
                            : "text-ink/55"
                      }
                    >
                      {formatSignedNaira(r.profit, true)}
                    </span>
                    <span className="ml-1.5 text-[11px] font-normal text-ink/48">
                      {r.marginPct.toFixed(1)}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
