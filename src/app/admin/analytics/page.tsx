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
import { Button } from "@/components/ui/Button";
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
    return <SkeletonPage variant="analytics" />;
  }

  const costPctOfSales = data.gmv > 0 ? (data.cost / data.gmv) * 100 : 0;
  const profitBarWidth = Math.min(100, Math.max(0, data.marginPct));
  const costBarWidth = Math.min(100, Math.max(0, 100 - profitBarWidth));

  return (
    <div className="space-y-5 lg:space-y-6">
      <AdminPageHeader
        description={`${data.windowDays}-day VTU revenue, provider cost spread, and per-transaction profit ledger.`}
        actions={
          <div className="flex gap-1 rounded-xl border border-line bg-white p-0.5">
            {[7, 14, 30, 90].map((d) => (
              <Button
                key={d}
                onClick={() => setDays(d)}
                size="sm"
                variant={days === d ? "secondary" : "ghost"}
                className={cn(
                  "h-8 rounded-lg border-0 px-2.5 font-mono-num text-[10px] shadow-none",
                  days === d
                    ? "bg-[#062419] text-white hover:bg-[#062419]"
                    : "text-ink/55 hover:text-ink"
                )}
              >
                {d}D
              </Button>
            ))}
          </div>
        }
      />

      {/* Primary 4 Revenue & Spread Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Net Profit (Your Spread) */}
        <div className="erp-hero-card relative overflow-hidden rounded-[22px] p-4 text-white sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-[#f2a63d]">
                Net Profit · {days}D
              </p>
              <p className="mt-0.5 text-[11px] text-white/62">
                Customer paid minus provider cost
              </p>
            </div>
            <span className="font-mono-num shrink-0 rounded-full border border-emerald-400/28 bg-emerald-400/16 px-2.5 py-0.5 text-[10px] font-semibold text-[#86efac]">
              {data.marginPct.toFixed(1)}% margin
            </span>
          </div>
          <p className="font-num mt-3 text-[26px] font-bold leading-none tracking-[-0.04em] text-white sm:text-[30px]">
            {formatSignedNaira(data.netProfit)}
          </p>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/12 pt-2.5 text-[11px]">
            <span className="font-mono-num text-white/72">
              {formatDelta(data.profitDeltaPct)}
            </span>
            <span className="font-num font-semibold text-[#86efac]">
              Avg {formatSignedNaira(data.avgProfitPerOrder, true)}/tx
            </span>
          </div>
        </div>

        {/* Card 2: Customer Sales (GMV) */}
        <div className="rounded-2xl border border-line bg-white p-4 shadow-[0_10px_28px_-24px_rgba(14,33,26,.35)] sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                Customer Sales (GMV)
              </p>
              <p className="mt-0.5 text-[11px] text-ink/45">
                Delivered VTU orders only
              </p>
            </div>
            {salesSeries.some((p) => p.value > 0) && (
              <Sparkline values={salesSeries.map((p) => p.value)} color="#008751" />
            )}
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold tracking-tight tabular-nums text-ink sm:text-[1.7rem]">
            {formatNaira(data.gmv)}
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-[11px]">
            <span className="font-mono-num text-green">
              {formatDelta(data.gmvDeltaPct)}
            </span>
            <span className="font-mono-num text-ink/55">
              {data.orders.toLocaleString("en-NG")} orders
            </span>
          </div>
        </div>

        {/* Card 3: Provider Wholesale Cost */}
        <div className="rounded-2xl border border-line bg-white p-4 shadow-[0_10px_28px_-24px_rgba(14,33,26,.35)] sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                Provider Cost
              </p>
              <p className="mt-0.5 text-[11px] text-ink/45">
                Paid to upstream wholesalers
              </p>
            </div>
            <span className="font-mono-num shrink-0 rounded-full border border-line bg-paper px-2 py-0.5 text-[10px] font-semibold text-ink/65">
              {costPctOfSales.toFixed(1)}%
            </span>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold tracking-tight tabular-nums text-ink sm:text-[1.7rem]">
            {formatNaira(data.cost)}
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-[11px]">
            <span className="font-mono-num text-ink/55">
              Avg order {formatNaira(data.avgOrder, { compact: true })}
            </span>
            <span className="font-mono-num text-ink/55">
              {providerRows.length} active rail{providerRows.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        {/* Card 4: Today's Profit (WAT) */}
        <div className="rounded-2xl border border-green/25 bg-green/[0.06] p-4 shadow-[0_10px_28px_-24px_rgba(14,33,26,.2)] sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green-deep">
                Today&apos;s Profit (WAT)
              </p>
              <p className="mt-0.5 text-[11px] text-ink/55">
                Live spread earned today
              </p>
            </div>
            <span className="font-mono-num shrink-0 rounded-full bg-green/15 px-2 py-0.5 text-[10px] font-bold text-green-deep">
              {data.todayOrders} tx
            </span>
          </div>
          <p className="font-mono-num mt-3 text-2xl font-bold tracking-tight tabular-nums text-green-deep sm:text-[1.7rem]">
            {formatSignedNaira(data.todayProfit)}
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-green/15 pt-2.5 text-[11px]">
            <span className="font-mono-num text-ink/65">
              Sales {formatNaira(data.todaySales, { compact: true })}
            </span>
            <span className="font-mono-num text-ink/55">
              Cost {formatNaira(data.todayCost, { compact: true })}
            </span>
          </div>
        </div>
      </div>

      {/* Glanceable Revenue Spread Equation Bar */}
      <section className="rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/55">
            REVENUE EQUATION ({days}D DELIVERED VTU)
          </p>
          <p className="font-mono-num text-xs text-ink/75 tabular-nums">
            <strong>{formatNaira(data.gmv, { compact: true })}</strong>{" "}
            <span className="text-ink/45">sales</span> −{" "}
            <strong>{formatNaira(data.cost, { compact: true })}</strong>{" "}
            <span className="text-ink/45">cost</span> ={" "}
            <strong className={data.netProfit >= 0 ? "text-green" : "text-danger"}>
              {formatSignedNaira(data.netProfit, true)}
            </strong>{" "}
            <span className="text-ink/50">({data.marginPct.toFixed(1)}%)</span>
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
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-[11px] text-ink/55">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-ink/25" aria-hidden />
              Provider Cost ({costPctOfSales.toFixed(1)}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-green" aria-hidden />
              Your Net Profit ({data.marginPct.toFixed(1)}%)
            </span>
          </div>
          <span className="font-mono-num text-[10px] text-ink/45">
            Wallet deposits ({formatNaira(data.walletFunding, { compact: true })}) excluded from profit
          </span>
        </div>
      </section>

      {/* Secondary Operational Strip */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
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
      <div className="grid gap-4 xl:grid-cols-12">
        <section className="rounded-2xl border border-line bg-white p-4 xl:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono-num text-[10px] font-semibold tracking-[0.14em] text-ink/45">
                DAILY PERFORMANCE TREND
              </p>
              <p className="mt-0.5 text-xs text-ink/55">
                {chartTab === "profit" && "Daily net profit earned (sales − provider cost)"}
                {chartTab === "sales" && "Daily customer sales volume (delivered VTU)"}
                {chartTab === "orders" && "Daily delivered VTU transaction count"}
                {chartTab === "failed" && "Daily failed or refunded VTU attempts"}
              </p>
            </div>
            <div
              className="inline-flex rounded-xl border border-line bg-paper p-0.5"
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
                    "min-h-8 rounded-lg px-2.5 font-mono-num text-[10px] font-semibold transition",
                    chartTab === id
                      ? "bg-green-deep text-paper"
                      : "text-ink/55 hover:text-ink"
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
              height={190}
              color="#008751"
              valuePrefix="₦"
            />
          )}
          {chartTab === "sales" && (
            <LineChart
              series={salesSeries}
              height={190}
              color="#D97706"
              valuePrefix="₦"
            />
          )}
          {chartTab === "orders" && (
            <BarChart series={orderSeries} height={190} color="#008751" />
          )}
          {chartTab === "failed" && (
            <LineChart series={failSeries} height={190} color="#E5484D" fill />
          )}
        </section>

        <section className="rounded-2xl border border-line bg-white p-4 xl:col-span-4">
          <div className="mb-3">
            <p className="font-mono-num text-[10px] font-semibold tracking-[0.14em] text-ink/45">
              ORDER STATUS SPLIT
            </p>
            <p className="mt-0.5 text-xs text-ink/55">VTU orders in {days}D window</p>
          </div>
          <DonutChart
            series={statusDonut}
            size={150}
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
      <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="tx-profit-heading"
              className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/60"
            >
              PER-TRANSACTION PROFIT BREAKDOWN
            </h2>
            <p className="mt-0.5 text-xs text-ink/50">
              Exact difference between customer payment and provider cost on every delivered order
            </p>
          </div>
          <input
            type="search"
            value={txQuery}
            onChange={(e) => setTxQuery(e.target.value)}
            placeholder="Filter ref, phone, plan, provider…"
            aria-label="Filter transactions by reference, phone, plan, or provider"
            className="h-9 w-full rounded-xl border border-line bg-paper px-3 text-xs text-ink placeholder:text-ink/40 focus:border-green focus:outline-none sm:w-64"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-3">
          <div className="flex flex-wrap gap-1">
            {SERVICE_FILTERS.map((svc) => (
              <button
                key={svc}
                type="button"
                aria-pressed={serviceFilter === svc}
                onClick={() => setServiceFilter(svc)}
                className={cn(
                  "min-h-8 rounded-full px-2.5 font-mono-num text-[10px] font-semibold transition",
                  serviceFilter === svc
                    ? "bg-green-deep text-paper"
                    : "bg-ink/[0.05] text-ink/60 hover:bg-ink/10"
                )}
              >
                {svc === "ALL" ? "All services" : formatServiceLabel(svc)}
              </button>
            ))}
          </div>
          <p className="font-mono-num text-[11px] text-ink/60 tabular-nums">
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
            {/* Mobile stacked profit cards */}
            <ul className="divide-y divide-line md:hidden">
              {filteredTransactions.map((tx) => (
                <li key={tx.orderRef} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/transactions/${tx.orderRef}`}
                        className="block truncate text-sm font-semibold text-ink hover:text-green"
                      >
                        {tx.planLabel}
                      </Link>
                      <p className="font-mono-num mt-0.5 text-[10px] text-ink/50">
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
                        {formatSignedNaira(tx.profit)}
                      </span>
                      <p className="font-mono-num mt-0.5 text-[10px] text-ink/45">
                        {tx.marginPct.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                  <div className="font-mono-num mt-2 grid grid-cols-3 gap-2 rounded-xl bg-paper px-2.5 py-2 text-[11px] tabular-nums">
                    <div>
                      <span className="block text-[9px] text-ink/45">PAID</span>
                      <span className="font-semibold text-ink">
                        {formatNaira(tx.customerPaid)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] text-ink/45">PROVIDER</span>
                      <span className="text-ink/75">
                        {formatNaira(tx.providerCost)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[9px] text-ink/45">REF</span>
                      <span className="truncate text-ink/60">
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
              className="hidden max-h-[520px] overflow-auto md:block"
            >
              <table className="w-full border-separate border-spacing-0 text-left text-xs">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="font-mono-num text-[10px] uppercase tracking-wider text-ink/50">
                    <th className="border-b border-line py-2.5 pr-3 font-semibold">
                      Order / Time
                    </th>
                    <th className="border-b border-line py-2.5 pr-3 font-semibold">
                      Product &amp; Recipient
                    </th>
                    <th className="border-b border-line py-2.5 pr-3 font-semibold">
                      Provider
                    </th>
                    <th className="border-b border-line py-2.5 pr-3 text-right font-semibold">
                      Customer Paid
                    </th>
                    <th className="border-b border-line py-2.5 pr-3 text-right font-semibold">
                      Provider Cost
                    </th>
                    <th className="border-b border-line py-2.5 text-right font-semibold">
                      Your Profit
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/65">
                  {filteredTransactions.map((tx) => (
                    <tr
                      key={tx.orderRef}
                      className="transition hover:bg-paper/75"
                    >
                      <th
                        scope="row"
                        className="whitespace-nowrap py-2.5 pr-3 font-normal"
                      >
                        <Link
                          href={`/admin/transactions/${tx.orderRef}`}
                          className="font-mono-num font-semibold text-ink hover:text-green hover:underline"
                        >
                          {tx.orderRef}
                        </Link>
                        <span className="font-mono-num block text-[10px] text-ink/45">
                          {formatNigeriaDateTime(tx.createdAt)}
                        </span>
                      </th>
                      <td className="py-2.5 pr-3">
                        <span className="block font-semibold text-ink">
                          {tx.planLabel}
                        </span>
                        <span className="font-mono-num text-[10px] text-ink/50">
                          {formatServiceLabel(tx.service)}
                          {tx.recipient ? ` · ${tx.recipient}` : ""}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="font-mono-num inline-flex rounded-md border border-line bg-paper px-2 py-0.5 text-[10px] font-semibold text-ink/75">
                          {wholesalerLabel(tx.wholesaler)}
                        </span>
                      </td>
                      <td className="font-mono-num whitespace-nowrap py-2.5 pr-3 text-right font-semibold tabular-nums text-ink">
                        {formatNaira(tx.customerPaid)}
                      </td>
                      <td className="font-mono-num whitespace-nowrap py-2.5 pr-3 text-right tabular-nums text-ink/70">
                        {formatNaira(tx.providerCost)}
                      </td>
                      <td className="font-mono-num whitespace-nowrap py-2.5 text-right tabular-nums">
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
                          <span className="text-[10px] font-medium opacity-75">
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
        "rounded-2xl border p-3.5",
        tone === "paper" && "border-line bg-white",
        tone === "green" && "border-green/25 bg-green/[0.05]",
        tone === "danger" && "border-danger/25 bg-danger/[0.05]"
      )}
    >
      <p className="font-mono-num text-[9px] font-semibold tracking-widest text-ink/45">
        {label}
      </p>
      <p
        className={cn(
          "font-mono-num mt-1 truncate text-lg font-bold tabular-nums",
          tone === "green" && "text-green-deep",
          tone === "danger" && "text-danger",
          tone === "paper" && "text-ink"
        )}
      >
        {value}
      </p>
      <p className="mt-0.5 truncate text-[11px] text-ink/50">{hint}</p>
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
    <section className="rounded-2xl border border-line bg-white p-4">
      <div className="mb-3">
        <h2 className="font-mono-num text-[10px] font-semibold tracking-[0.14em] text-ink/50">
          {title}
        </h2>
        <p className="mt-0.5 text-xs text-ink/50">{subtitle}</p>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-ink/50">{emptyLabel}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="font-mono-num border-b border-line text-[10px] text-ink/45">
                <th className="py-1.5 pr-2 font-semibold">NAME</th>
                <th className="py-1.5 pr-2 text-right font-semibold">TX</th>
                <th className="py-1.5 pr-2 text-right font-semibold">SALES</th>
                <th className="py-1.5 pr-2 text-right font-semibold">COST</th>
                <th className="py-1.5 text-right font-semibold">PROFIT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/65">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="py-2 pr-2 font-semibold text-ink">{r.label}</td>
                  <td className="font-mono-num py-2 pr-2 text-right text-ink/65 tabular-nums">
                    {r.count}
                  </td>
                  <td className="font-mono-num py-2 pr-2 text-right text-ink/80 tabular-nums">
                    {formatNaira(r.gmv, { compact: true })}
                  </td>
                  <td className="font-mono-num py-2 pr-2 text-right text-ink/60 tabular-nums">
                    {formatNaira(r.cost, { compact: true })}
                  </td>
                  <td className="font-mono-num py-2 text-right font-bold tabular-nums">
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
                    <span className="ml-1 text-[10px] font-normal text-ink/45">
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
