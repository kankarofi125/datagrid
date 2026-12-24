"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { TABLE_DENSE } from "@/components/admin/tables";
import { AdminAnalyticsSkeleton } from "@/components/admin/AdminSkeletons";
import { BarList, ShareBar, Sparkline, TrendChart } from "@/components/admin/charts";
import { compactNaira, formatCount, formatDayKey, orderTitle, wholesalerLabel } from "@/components/admin/format";
import {
  AdminPanel,
  DeltaNote,
  EmptyState,
  FIELD_SEARCH_CLASS,
  SegmentedControl,
  ServiceTile,
  StatTile,
  ROWS_IN,
} from "@/components/admin/ui";
import { formatNaira } from "@/lib/money";
import { formatNigeriaDateTime } from "@/lib/time";
import { cn } from "@/lib/cn";
import { LoadFailure } from "@/components/ui/Skeleton";
import { useRealtimeRefresh } from "@/hooks/useRealtime";
import { formatServiceLabel } from "@/components/ui/StatusBadge";
import { Icon } from "@/components/ui/Icon";
import { useEntrance } from "@/components/buy/useEntrance";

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
  hasPriorSales?: boolean;
  hasPriorProfit?: boolean;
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

const TRENDS = {
  profit: { label: "Profit", series: "Net profit", field: "revenue", description: "Net profit per day" },
  sales: { label: "Sales", series: "Sales", field: "gmv", description: "Customer payments on delivered orders, per day" },
  orders: { label: "Orders", series: "Delivered", field: "orders", description: "Delivered orders per day" },
  failed: { label: "Failed", series: "Failed", field: "failed", description: "Failed or refunded orders per day" },
} as const;

/** Status colours, not the categorical palette. */
const STATUS_META: Record<string, { label: string; color: string }> = {
  DELIVERED: { label: "Delivered", color: "var(--success)" },
  PROCESSING: { label: "Processing", color: "var(--info)" },
  PENDING: { label: "Pending", color: "var(--info-bright)" },
  FAILED: { label: "Failed", color: "var(--danger)" },
  REFUNDED: { label: "Refunded", color: "var(--moss)" },
};

function formatSignedNaira(amount: number, compact = false): string {
  const prefix = amount > 0 ? "+" : amount < 0 ? "−" : "";
  return `${prefix}${formatNaira(Math.abs(amount), { compact })}`;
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

  useRealtimeRefresh("admin:ops", load, ["tx:delivered", "tx:refunded", "invalidate"]);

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

  const rowsKey = data ? `${data.windowDays}|${serviceFilter}` : "";
  const rowsIn = useEntrance(rowsKey) ? ROWS_IN : undefined;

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
    return <AdminAnalyticsSkeleton />;
  }

  const costPctOfSales = data.gmv > 0 ? (data.cost / data.gmv) * 100 : 0;
  const commissions = data.referralCommissions ?? 0;
  const period = `previous ${days} days`;
  const daily = data.daily || [];
  const spark = daily.slice(-12);
  const points = daily.map((d) => ({
    key: d.date,
    label: formatDayKey(d.date),
    fullLabel: formatDayKey(d.date, true),
  }));
  const trend = TRENDS[chartTab];
  const isMoney = chartTab === "profit" || chartTab === "sales";
  const statusRows = Object.entries(data.byStatus)
    .map(([status, value]) => ({
      label: STATUS_META[status]?.label ?? status.charAt(0) + status.slice(1).toLowerCase(),
      value,
      color: STATUS_META[status]?.color ?? "var(--moss-light)",
    }))
    .sort((a, b) => b.value - a.value);
  const statusTotal = statusRows.reduce((sum, r) => sum + r.value, 0);

  return (
    <div className="rise-group space-y-gutter">
      <AdminPageHeader
        title="Analytics"
        actions={
          <SegmentedControl
            className="bg-card!"
            label="Analytics window"
            value={days}
            onChange={setDays}
            options={[7, 14, 30, 90].map((d) => ({ value: d, label: `${d} days` }))}
          />
        }
      />

      <div className="bento grid-cols-2 xl:grid-cols-4">
        <StatTile
          tone="forest"
          label="Net profit"
          title={formatSignedNaira(data.netProfit)}
          value={compactNaira(data.netProfit)}
          badge={<span className="num shrink-0 text-xs font-semibold text-ink/76">{data.marginPct.toFixed(1)}% margin</span>}
          spark={<Sparkline values={spark.map((d) => d.revenue)} inverse />}
          footer={<DeltaNote inverse pct={data.hasPriorProfit === false ? null : data.profitDeltaPct} versus={period} />}
        />
        <StatTile
          label="Sales"
          title={formatNaira(data.gmv)}
          value={compactNaira(data.gmv)}
          badge={<span className="num shrink-0 text-xs text-ink/65">{formatCount(data.orders)} orders</span>}
          spark={<Sparkline values={spark.map((d) => d.gmv)} />}
          footer={<DeltaNote pct={data.hasPriorSales === false ? null : data.gmvDeltaPct} versus={period} />}
        />
        <StatTile
          label="Provider cost"
          title={formatNaira(data.cost)}
          value={compactNaira(data.cost)}
          spark={<Sparkline values={spark.map((d) => d.cost)} />}
          footer={
            <p className="text-xs text-ink/65">
              <span className="num font-semibold text-ink">{costPctOfSales.toFixed(1)}%</span> of sales
            </p>
          }
        />
        <StatTile
          label="Today's profit"
          title={formatSignedNaira(data.todayProfit)}
          value={compactNaira(data.todayProfit)}
          badge={<span className="num shrink-0 text-xs text-ink/65">{data.todayOrders} orders</span>}
          footer={
            <p className="num text-xs text-ink/65">
              Sales {compactNaira(data.todaySales)} · cost {compactNaira(data.todayCost)}
            </p>
          }
        />
      </div>

      <div className="bento xl:grid-cols-12">
        <AdminPanel
          title="Daily trend"
          description={trend.description}
          className="xl:col-span-8"
          actions={
            <SegmentedControl
              mode="tab"
              label="Chart metric"
              value={chartTab}
              onChange={setChartTab}
              options={(Object.keys(TRENDS) as ChartMetric[]).map((id) => ({ value: id, label: TRENDS[id].label }))}
            />
          }
        >
          <TrendChart
            key={chartTab}
            points={points}
            series={[{ label: trend.series, color: "var(--chart-1)", values: daily.map((d) => d[trend.field]) }]}
            kind={chartTab === "orders" || chartTab === "failed" ? "bar" : "line"}
            integers={!isMoney}
            height={260}
            ariaLabel={trend.description}
            format={isMoney ? (v) => formatNaira(v) : formatCount}
            axisFormat={isMoney ? compactNaira : formatCount}
            emptyLabel={chartTab === "failed" ? "No failed orders in this period" : "No delivered orders in this period"}
          />
        </AdminPanel>

        <AdminPanel
          title="Order outcomes"
          description={`${formatCount(statusTotal)} orders in ${days} days`}
          className="xl:col-span-4"
          bodyClassName="flex flex-col justify-between gap-5"
        >
          <BarList
            rows={statusRows.map((r) => ({
              ...r,
              note: statusTotal ? `${Math.round((r.value / statusTotal) * 100)}%` : undefined,
            }))}
            format={formatCount}
            emptyLabel="No orders in this period"
          />
          <dl className="grid grid-cols-2 gap-3 border-t border-line pt-4">
            <div>
              <dt className="text-xs text-ink/65">Success rate</dt>
              <dd className="num text-xl font-bold text-ink">{data.successRate.toFixed(1)}%</dd>
            </div>
            <div>
              <dt className="text-xs text-ink/65">Failed or refunded</dt>
              <dd className={cn("num text-xl font-bold", data.failed > 0 ? "text-danger" : "text-ink")}>
                {formatCount(data.failed)}
              </dd>
            </div>
          </dl>
        </AdminPanel>
      </div>

      <div className="bento xl:grid-cols-12">
        <AdminPanel
          title="Where sales go"
          description="Provider cost, referral payouts and what you keep"
          className="xl:col-span-8"
        >
          {data.gmv > 0 ? (
            <ShareBar
              format={(v) => formatNaira(v)}
              parts={[
                { label: "Provider cost", value: data.cost, color: "var(--chart-1)" },
                ...(commissions > 0
                  ? [{ label: "Referral payouts", value: commissions, color: "var(--chart-2)" }]
                  : []),
                { label: "Net profit", value: data.netProfit, color: "var(--chart-3)" },
              ]}
            />
          ) : (
            <EmptyState icon="chart" title="No sales yet" message="Delivered orders will appear here." />
          )}
          {data.netProfit < 0 ? (
            <p className="mt-3 flex items-center gap-1.5 text-[13px] text-danger">
              <Icon name="alert" size={16} />
              Costs are above sales by {formatNaira(Math.abs(data.netProfit))}.
            </p>
          ) : null}
          <p className="mt-3 border-t border-line pt-3 text-xs text-ink/65">
            Wallet deposits of <span className="num">{formatNaira(data.walletFunding)}</span> are not counted as sales.
          </p>
        </AdminPanel>

        <AdminPanel title="Customers and funding" className="xl:col-span-4" bodyClassName="!p-0 !pt-2">
          <dl>
            {[
              ["Customers", formatCount(data.users), `${formatCount(data.newUsers)} new · ${formatCount(data.agents)} agents`],
              ["Wallet deposits", compactNaira(data.walletFunding), `${formatCount(data.walletFundingCount)} payments in`],
              ["Average order", compactNaira(data.avgOrder), `${formatSignedNaira(data.avgProfitPerOrder, true)} profit per order`],
            ].map(([label, value, hint]) => (
              <div key={label} className="list-row justify-between border-t border-line !px-4 first:border-t-0 lg:!px-5">
                <dt className="min-w-0">
                  <span className="block text-[13px] font-medium text-ink">{label}</span>
                  <span className="num block text-xs text-ink/65">{hint}</span>
                </dt>
                <dd className="num shrink-0 text-base font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </AdminPanel>
      </div>

      <div className="bento items-start xl:grid-cols-2">
        <BreakdownCard
          title="Profit by service"
          subtitle="What you earned on each product"
          rows={serviceRows.map((r) => ({
            key: r.service,
            label: formatServiceLabel(r.service),
            count: r.count,
            gmv: r.gmv,
            cost: r.cost,
            profit: r.profit,
            marginPct: r.marginPct,
          }))}
          emptyLabel="No delivered orders in this period."
        />
        <BreakdownCard
          title="Profit by provider"
          subtitle="What you earned through each provider"
          rows={providerRows.map((r) => ({
            key: r.provider,
            label: wholesalerLabel(r.provider),
            count: r.count,
            gmv: r.gmv,
            cost: r.cost,
            profit: r.profit,
            marginPct: r.marginPct,
          }))}
          emptyLabel="No delivered provider orders yet."
        />
      </div>

      <AdminPanel
        flush
        title="Profit per order"
        titleId="tx-profit-heading"
        description="Customer payment minus provider cost on delivered orders"
        actions={
          <input
            type="search"
            value={txQuery}
            onChange={(e) => setTxQuery(e.target.value)}
            placeholder="Ref, phone, plan or provider"
            aria-label="Filter transactions by reference, phone, plan, or provider"
            className={cn(FIELD_SEARCH_CLASS, "sm:w-72")}
          />
        }
        className="animate-none! [&>div:first-child>div:last-child]:w-full sm:[&>div:first-child>div:last-child]:w-auto"
      >
        <div className="space-y-2 border-b border-line px-4 py-3 lg:px-5">
          <div className="no-scrollbar flex max-w-full gap-1.5 overflow-x-auto sm:flex-wrap">
            {SERVICE_FILTERS.map((svc) => (
              <button
                key={svc}
                type="button"
                aria-pressed={serviceFilter === svc}
                onClick={() => setServiceFilter(svc)}
                className="chip"
              >
                {svc === "ALL" ? "All services" : formatServiceLabel(svc)}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink/65">
            <span className="num">{filteredTransactions.length}</span> orders · paid{" "}
            <strong className="num text-ink">{formatNaira(filteredTotals.sales)}</strong> · cost{" "}
            <strong className="num text-ink">{formatNaira(filteredTotals.cost)}</strong> · profit{" "}
            <strong className={cn("num", profitTone(filteredTotals.profit))}>
              {formatSignedNaira(filteredTotals.profit)}
            </strong>
          </p>
        </div>

        {filteredTransactions.length === 0 ? (
          <EmptyState icon="search" title="No matching orders" message="Try another service or search term." />
        ) : (
          <>
            <ul key={rowsKey} className={cn("lg:max-h-[540px] lg:overflow-auto xl:hidden", rowsIn)}>
              {filteredTransactions.map((tx) => (
                <li key={tx.orderRef}>
                  <Link href={`/admin/transactions/${tx.orderRef}`} className="list-row !px-4 lg:!px-5">
                    <ServiceTile service={tx.service} networkCode={tx.networkCode} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">{orderTitle(tx.planLabel, tx.service)}</span>
                      <span className="num block truncate text-xs text-ink/65">
                        {tx.recipient ? `${tx.recipient} · ` : ""}
                        {wholesalerLabel(tx.wholesaler)}
                      </span>
                      <span className="num block truncate text-xs text-ink/65">{formatNigeriaDateTime(tx.createdAt)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="num block text-[13px] font-semibold text-ink">{formatNaira(tx.customerPaid)}</span>
                      <span className={cn("num block text-xs font-semibold", profitTone(tx.profit))}>
                        {formatSignedNaira(tx.profit)}
                      </span>
                      <span className="num block text-[11px] text-ink/65">{tx.marginPct.toFixed(1)}%</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            <div tabIndex={0} role="region" aria-labelledby="tx-profit-heading" className={cn("hidden max-h-[540px] overflow-auto xl:block", TABLE_DENSE)}>
              <table className="data-table">
                <thead className="sticky top-0 z-10 bg-card">
                  <tr>
                    <th scope="col">Order and time</th>
                    <th scope="col">Product and recipient</th>
                    <th scope="col">Provider</th>
                    <th scope="col" className="amount">Paid</th>
                    <th scope="col" className="amount">Cost</th>
                    <th scope="col" className="amount">Profit</th>
                    <th scope="col" className="amount">Margin</th>
                  </tr>
                </thead>
                <tbody key={rowsKey} className={rowsIn}>
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.orderRef}>
                      <td className="whitespace-nowrap">
                        <Link href={`/admin/transactions/${tx.orderRef}`} className="num font-semibold text-ink hover:text-brand">
                          {tx.orderRef}
                        </Link>
                        <span className="num block text-xs text-ink/65">{formatNigeriaDateTime(tx.createdAt)}</span>
                      </td>
                      <td>
                        <span className="block font-medium">{orderTitle(tx.planLabel, tx.service)}</span>
                        <span className="num text-xs text-ink/65">
                          {formatServiceLabel(tx.service)}
                          {tx.recipient ? ` · ${tx.recipient}` : ""}
                        </span>
                      </td>
                      <td className="whitespace-nowrap">{wholesalerLabel(tx.wholesaler)}</td>
                      <td className="amount num font-semibold">{formatNaira(tx.customerPaid)}</td>
                      <td className="amount num text-ink/72">{formatNaira(tx.providerCost)}</td>
                      <td className={cn("amount num font-semibold", profitTone(tx.profit))}>
                        {formatSignedNaira(tx.profit)}
                      </td>
                      <td className="amount num text-ink/65">{tx.marginPct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </AdminPanel>
    </div>
  );
}

function profitTone(value: number) {
  return value > 0 ? "text-success" : value < 0 ? "text-danger" : "text-ink/65";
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
    <AdminPanel title={title} description={subtitle}>
      {rows.length === 0 ? (
        <EmptyState icon="chart" title="Nothing to compare yet" message={emptyLabel} />
      ) : (
        <>
          <BarList
            rows={rows.map((r) => ({ label: r.label, value: r.profit }))}
            format={(v) => formatSignedNaira(v)}
          />
          <div role="region" aria-label={`${title} table`} tabIndex={0} className={cn("mt-4 overflow-x-auto rounded-control bg-well", TABLE_DENSE)}>
            <table className="data-table [&_td]:!px-2.5 [&_th]:!px-2.5">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col" className="amount">Orders</th>
                  <th scope="col" className="amount">Sales</th>
                  <th scope="col" className="amount max-sm:hidden">Cost</th>
                  <th scope="col" className="amount">Margin</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td className="whitespace-nowrap font-medium">{r.label}</td>
                    <td className="amount num">{formatCount(r.count)}</td>
                    <td className="amount num">{compactNaira(r.gmv)}</td>
                    <td className="amount num max-sm:hidden">{compactNaira(r.cost)}</td>
                    <td className="amount num">{r.marginPct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminPanel>
  );
}
