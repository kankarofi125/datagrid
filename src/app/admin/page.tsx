"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AdminOverviewSkeleton } from "@/components/admin/AdminSkeletons";
import { AdminSpreadChart, type DailySpreadPoint } from "@/components/admin/AdminSpreadChart";
import { ShareBar, Sparkline } from "@/components/admin/charts";
import { compactNaira, formatCount, orderTitle, wholesalerLabel } from "@/components/admin/format";
import {
  AdminPanel,
  DeltaNote,
  EmptyState,
  PanelLink,
  SegmentedControl,
  ServiceTile,
  StatTile,
  ROWS_IN,
} from "@/components/admin/ui";
import { TABLE_DENSE } from "@/components/admin/tables";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { LoadFailure } from "@/components/ui/Skeleton";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { useRealtimeRefresh } from "@/hooks/useRealtime";
import type { AdminRailSummary } from "@/lib/admin-telemetry";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { useEntrance } from "@/components/buy/useEntrance";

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
  hasPriorSales?: boolean;
  hasPriorProfit?: boolean;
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

/** Colour follows the service, never its rank. */
const MIX_COLORS: Record<string, string> = {
  DATA: "var(--chart-1)",
  AIRTIME: "var(--chart-2)",
  ELECTRICITY: "var(--chart-3)",
  CABLE: "var(--chart-4)",
  EXAM_PIN: "var(--chart-5)",
};

const LEDGER_FILTERS = [
  { value: "ALL", label: "All" },
  { value: "DATA", label: "Data" },
  { value: "ELECTRICITY", label: "Electricity" },
  { value: "CABLE", label: "Cable" },
  { value: "AIRTIME", label: "Airtime" },
] as const;

const ROLE_LABELS = { PRIMARY: "Primary", AUTO: "Auto", BACKUP: "Backup" } as const;

function maskPhoneShort(raw: string | null): string {
  if (!raw) return "—";
  if (raw.length <= 8) return raw;
  return `${raw.slice(0, 4)}…${raw.slice(-4)}`;
}

function formatSigned(amount: number) {
  const sign = amount > 0 ? "+" : amount < 0 ? "−" : "";
  return `${sign}${formatNaira(Math.abs(amount))}`;
}

export default function AdminOverviewPage() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<OverviewAnalytics | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState<string>("ALL");
  // Orders not finished yet, counted by the transactions endpoint. Null until it answers.
  const [waiting, setWaiting] = useState<{ processing: number; pending: number } | "failed" | null>(null);

  const loadWaiting = useCallback(() => {
    fetch("/api/admin/transactions?take=1", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) =>
        setWaiting({
          processing: d.statusCounts?.PROCESSING ?? 0,
          pending: d.statusCounts?.PENDING ?? 0,
        })
      )
      .catch(() => setWaiting("failed"));
  }, []);

  const load = useCallback(
    (silent = false) => {
      if (!silent) setRefreshing(true);
      setLoadError(false);
      loadWaiting();
      fetch(`/api/admin/analytics?days=${days}`, { cache: "no-store" })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then(setData)
        .catch(() => setLoadError(true))
        .finally(() => setRefreshing(false));
    },
    [days, loadWaiting]
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() => load(false));
    return () => cancelAnimationFrame(frame);
  }, [load]);

  useRealtimeRefresh("admin:ops", () => load(true), [
    "tx:delivered",
    "tx:refunded",
    "invalidate",
  ]);

  const serviceMix = useMemo(() => {
    let other = 0;
    const parts: { label: string; value: number; color: string }[] = [];
    for (const [service, color] of Object.entries(MIX_COLORS)) {
      const value = data?.byService?.[service]?.gmv ?? 0;
      if (value > 0) parts.push({ label: formatServiceLabel(service), value, color });
    }
    for (const [service, stats] of Object.entries(data?.byService || {})) {
      if (!MIX_COLORS[service]) other += stats.gmv;
    }
    if (other > 0) parts.push({ label: "Other", value: other, color: "var(--moss-light)" });
    return parts;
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
      "Provider",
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
    a.download = `datagrid-overview-${data.windowDays}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const rowsKey = data ? `${data.windowDays}|${ledgerFilter}` : "";
  const rowsIn = useEntrance(rowsKey) ? ROWS_IN : undefined;

  if (loadError && !data) {
    return (
      <LoadFailure
        title="Overview could not load"
        message="Check your connection and try again."
        onRetry={() => load(false)}
      />
    );
  }

  if (!data) {
    return <AdminOverviewSkeleton />;
  }

  const netProfit = data.netProfit ?? data.revenue;
  const marginPct = data.marginPct ?? (data.gmv > 0 ? (netProfit / data.gmv) * 100 : 0);
  const costSharePct = data.gmv > 0 ? (data.cost / data.gmv) * 100 : 0;
  const daily = data.daily || [];
  const spark = daily.slice(-12);
  const yesterdaySales = daily.length > 1 ? daily[daily.length - 2].gmv : 0;
  const todaySales = data.todaySales ?? 0;
  const todayOrders = data.todayOrders ?? 0;
  const rails = data.railSummary?.rails || [];
  const totalFloatNgn = data.railSummary?.totalFloatNgn ?? 0;
  const openDisputes = data.openDisputes ?? 0;
  // Describe the data on screen: a failed or pending refetch keeps the old window.
  const period = `previous ${data.windowDays} days`;

  const troubled = rails.filter((rail) => rail.status === "DEGRADED");
  const listedRails = [...troubled, ...rails.filter((rail) => rail.status !== "DEGRADED")].slice(0, 4);
  const waitingCount = waiting && waiting !== "failed" ? waiting.processing + waiting.pending : null;

  return (
    <div className="rise-group space-y-gutter">
      <h1 className="sr-only">Overview</h1>

      {/* What needs a person now. */}
      <div className="bento grid-cols-2 xl:grid-cols-12">
        <section className="forest-card grid-mark col-span-2 flex flex-col p-5 xl:col-span-5">
          <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Waiting orders</h2>
          <p className="num display mt-3 text-[64px] text-ink">
            {waitingCount === null ? "—" : formatCount(waitingCount)}
          </p>
          <p className="num mb-4 mt-1 text-sm text-ink/72">
            {waiting === "failed"
              ? "The count could not load. Press Refresh."
              : waiting === null
                ? "Counting…"
                : `${formatCount(waiting.processing)} processing · ${formatCount(waiting.pending)} pending`}
          </p>
          <ButtonLink
            href="/admin/transactions?status=PROCESSING"
            variant={waitingCount ? "primary" : "inverse-ghost"}
            className="mt-auto self-start max-sm:self-stretch"
          >
            {waitingCount ? "Check waiting orders" : "See orders"}
          </ButtonLink>
        </section>

        <Link href="/admin/disputes" className="surface surface-interactive col-span-2 flex flex-col p-5 sm:col-span-1 xl:col-span-3">
          <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Open disputes</h2>
          <span className={cn("num display mt-2 text-[44px] sm:mt-3 sm:text-[64px]", openDisputes > 0 ? "text-warning" : "text-ink")}>
            {formatCount(openDisputes)}
          </span>
          <span className="mt-1 text-sm text-ink/65">
            {openDisputes > 0 ? "Waiting for your decision" : "Nothing to decide"}
          </span>
          <span className="mt-auto inline-flex items-center gap-1 pt-3 text-sm font-semibold text-brand">
            Review disputes
            <Icon name="chevron-right" size={16} />
          </span>
        </Link>

        <AdminPanel
          title={
            troubled.length
              ? `${troubled.length} ${troubled.length === 1 ? "provider needs" : "providers need"} a look`
              : "Providers"
          }
          description={
            rails.some((rail) => rail.balanceNgn != null)
              ? `${formatNaira(totalFloatNgn, { compact: true })} total balance`
              : "Not checked yet"
          }
          actions={<PanelLink href="/admin/providers">Manage</PanelLink>}
          className="col-span-2 sm:col-span-1 xl:col-span-4"
          bodyClassName="flex flex-col !px-0 !pb-2 !pt-1"
        >
          {rails.length === 0 ? (
            <EmptyState
              icon="server"
              title="No health data yet"
              message="Run a health check to see balances here."
              action={
                <ButtonLink href="/admin/providers" variant="soft" size="sm" className="h-11 lg:h-9">
                  Check providers
                </ButtonLink>
              }
              className="flex-1 py-4!"
            />
          ) : (
            <ul>
              {listedRails.map((rail) => (
                <li key={rail.id} className="flex items-center gap-3 px-4 py-1.5 lg:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink">{rail.label}</p>
                    <p className="num truncate text-xs text-ink/65">
                      {ROLE_LABELS[rail.role]}
                      {rail.latencyMs != null ? ` · ${rail.latencyMs} ms` : ""}
                      {rail.planCount > 0 ? ` · ${rail.planCount} plans` : ` · ${rail.domains.join(", ")}`}
                    </p>
                  </div>
                  <span className="num shrink-0 text-[13px] font-semibold text-ink">
                    {rail.balanceNgn != null
                      ? formatNaira(rail.balanceNgn, { compact: true })
                      : "—"}
                  </span>
                  <StatusBadge status={rail.status} size="xs" />
                </li>
              ))}
            </ul>
          )}
          <p className="num mt-auto px-4 pt-2 text-xs text-ink/65 lg:px-5">
            {rails.length > listedRails.length ? `${rails.length - listedRails.length} more · ` : ""}
            {formatCount(data.railSummary?.totalPlansCached ?? 0)} data plans cached
          </p>
        </AdminPanel>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <SegmentedControl
          label="Reporting window"
          value={days}
          onChange={setDays}
          className="bg-card!"
          options={[
            { value: 7, label: "7 days" },
            { value: 30, label: "30 days" },
            { value: 90, label: "90 days" },
          ]}
        />
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => load(false)}
            disabled={refreshing}
            aria-label="Refresh"
            className="h-11 min-w-11"
          >
            <Icon name="refresh" size={16} className={cn(refreshing && "animate-spin")} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={exportCsv} className="h-11">
            <Icon name="download" size={16} />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Money: today, then the chosen window. */}
      <div className="bento grid-cols-2 xl:grid-cols-12">
        <StatTile
          className="col-span-2 xl:col-span-3"
          label="Today's sales"
          title={formatNaira(todaySales)}
          value={formatNaira(todaySales, { compact: true })}
          badge={
            <span className="num shrink-0 text-xs text-ink/65">
              {formatCount(todayOrders)} {todayOrders === 1 ? "order" : "orders"}
            </span>
          }
          footer={
            <>
              <p className="num text-sm text-ink/72">
                Profit today <strong className="font-bold text-ink">{formatNaira(data.todayProfit ?? 0, { compact: true })}</strong>
              </p>
              {yesterdaySales > 0 ? (
                <DeltaNote pct={((todaySales - yesterdaySales) / yesterdaySales) * 100} versus="all of yesterday" />
              ) : (
                <p className="text-xs text-ink/65">No sales yesterday</p>
              )}
            </>
          }
        />
        <StatTile
          className="col-span-2 xl:col-span-3"
          label="Net profit"
          title={formatNaira(netProfit)}
          value={compactNaira(netProfit)}
          badge={<span className="num shrink-0 text-xs font-semibold text-ink/65">{marginPct.toFixed(1)}% margin</span>}
          spark={<Sparkline values={spark.map((d) => d.revenue)} />}
          footer={<DeltaNote pct={data.hasPriorProfit === false ? null : (data.profitDeltaPct ?? 0)} versus={period} />}
        />
        <StatTile
          className="xl:col-span-3"
          label="Sales"
          href="/admin/transactions"
          title={formatNaira(data.gmv)}
          value={compactNaira(data.gmv)}
          spark={<Sparkline values={spark.map((d) => d.gmv)} />}
          footer={<DeltaNote pct={data.hasPriorSales === false ? null : (data.gmvDeltaPct ?? 0)} versus={period} />}
        />
        <StatTile
          className="xl:col-span-3"
          label="Provider cost"
          title={formatNaira(data.cost)}
          value={compactNaira(data.cost)}
          spark={<Sparkline values={spark.map((d) => d.cost)} />}
          footer={
            <p className="text-xs text-ink/65">
              <span className="num font-semibold text-ink">{costSharePct.toFixed(1)}%</span> of sales
            </p>
          }
        />
      </div>

      <dl className="surface grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3 sm:grid-cols-3 lg:grid-cols-5 lg:px-5">
        {[
          ["Profit per order", formatNaira(data.avgProfitPerOrder ?? 0, { compact: true })],
          ["Delivered orders", formatCount(data.orders)],
          ["Success rate", `${data.successRate.toFixed(1)}%`],
          ["Customers", formatCount(data.users)],
          ["Agents", formatCount(data.agents)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-ink/65">{label}</dt>
            <dd className="num text-base font-bold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="bento xl:grid-cols-12">
        <AdminSpreadChart daily={daily} className="xl:col-span-8" />
        <AdminPanel
          title="Service mix"
          description={`Share of sales, last ${data.windowDays} days`}
          actions={<PanelLink href="/admin/analytics">Analytics</PanelLink>}
          className="xl:col-span-4"
        >
          {serviceMix.length ? (
            <ShareBar parts={serviceMix} format={compactNaira} />
          ) : (
            <EmptyState icon="chart" title="No sales yet" message="Delivered orders will appear here." />
          )}
        </AdminPanel>
      </div>

      <AdminPanel
        flush
        title="Recent orders"
        titleId="recent-orders"
        className="animate-none!"
        actions={
          <>
            <SegmentedControl
              label="Filter orders by service"
              value={ledgerFilter}
              onChange={setLedgerFilter}
              options={LEDGER_FILTERS}
            />
            <PanelLink href="/admin/transactions">View all</PanelLink>
          </>
        }
      >
        {filteredRecent.length === 0 ? (
          <EmptyState icon="receipt" title="No orders to show" message="No recent orders match this filter." />
        ) : (
          <>
            <ul key={rowsKey} className={cn("xl:hidden", rowsIn)}>
              {filteredRecent.map((t) => (
                <li key={t.orderRef}>
                  <Link href={`/admin/transactions/${t.orderRef}`} className="list-row !px-4 lg:!px-5">
                    <ServiceTile service={t.service} networkCode={t.networkCode} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">
                        {orderTitle(t.planLabel, t.service)}
                      </span>
                      <span className="num block truncate text-xs text-ink/65">
                        {maskPhoneShort(t.phone)}
                        {t.wholesaler ? ` · ${wholesalerLabel(t.wholesaler)}` : ""}
                      </span>
                      {t.profit != null ? (
                        <span className={cn("num block text-xs", t.profit > 0 ? "text-success" : t.profit < 0 ? "text-danger" : "text-ink/65")}>
                          Profit {formatSigned(t.profit)}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="num text-[13px] font-semibold text-ink">{formatNaira(t.amount)}</span>
                      <StatusBadge status={t.status} size="xs" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            <div role="region" aria-labelledby="recent-orders" tabIndex={0} className={cn("hidden overflow-x-auto xl:block", TABLE_DENSE)}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Service and plan</th>
                    <th scope="col">Recipient</th>
                    <th scope="col">Provider</th>
                    <th scope="col" className="amount">Paid</th>
                    <th scope="col" className="amount">Cost</th>
                    <th scope="col" className="amount">Profit</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody key={rowsKey} className={rowsIn}>
                  {filteredRecent.map((t) => (
                    <tr key={t.orderRef}>
                      <td className="whitespace-nowrap">
                        <Link href={`/admin/transactions/${t.orderRef}`} className="num font-semibold text-ink hover:text-brand">
                          {t.orderRef}
                        </Link>
                      </td>
                      <td>
                        <span className="flex items-center gap-2.5">
                          <ServiceTile service={t.service} networkCode={t.networkCode} />
                          <span className="max-w-[200px] truncate">
                            {orderTitle(t.planLabel, t.service)}
                          </span>
                        </span>
                      </td>
                      <td className="num whitespace-nowrap">{t.phone || "—"}</td>
                      <td className="whitespace-nowrap">{wholesalerLabel(t.wholesaler || "direct")}</td>
                      <td className="amount num font-semibold">{formatNaira(t.amount)}</td>
                      <td className="amount num text-ink/72">{t.cost != null ? formatNaira(t.cost) : "—"}</td>
                      <td className={cn("amount num font-semibold", (t.profit ?? 0) > 0 ? "text-success" : (t.profit ?? 0) < 0 ? "text-danger" : "text-ink/65")}>
                        {t.profit != null ? formatSigned(t.profit) : "—"}
                      </td>
                      <td><StatusBadge status={t.status} size="xs" /></td>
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
