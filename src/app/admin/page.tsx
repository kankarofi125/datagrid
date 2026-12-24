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
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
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

  return (
    <div className="rise-group space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          label="Reporting window"
          value={days}
          onChange={setDays}
          options={[
            { value: 7, label: "7 days" },
            { value: 30, label: "30 days" },
            { value: 90, label: "90 days" },
          ]}
        />
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => load(false)}
            disabled={refreshing}
            aria-label="Refresh"
            className="h-11 min-w-11 lg:h-9"
          >
            <Icon name="refresh" size={16} className={cn(refreshing && "animate-spin")} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={exportCsv} className="h-11 lg:h-9">
            <Icon name="download" size={16} />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:gap-4 xl:grid-cols-4">
        <StatTile
          tone="forest"
          label="Net profit"
          title={formatNaira(netProfit)}
          value={compactNaira(netProfit)}
          badge={<span className="num shrink-0 text-xs font-semibold text-moss-light">{marginPct.toFixed(1)}% margin</span>}
          spark={<Sparkline values={spark.map((d) => d.revenue)} inverse />}
          footer={<DeltaNote inverse pct={data.hasPriorProfit === false ? null : (data.profitDeltaPct ?? 0)} versus={period} />}
        />
        <StatTile
          label="Sales"
          href="/admin/transactions"
          title={formatNaira(data.gmv)}
          value={compactNaira(data.gmv)}
          spark={<Sparkline values={spark.map((d) => d.gmv)} />}
          footer={<DeltaNote pct={data.hasPriorSales === false ? null : (data.gmvDeltaPct ?? 0)} versus={period} />}
        />
        <StatTile
          label="Provider cost"
          title={formatNaira(data.cost)}
          value={compactNaira(data.cost)}
          spark={<Sparkline values={spark.map((d) => d.cost)} />}
          footer={
            <p className="text-xs text-ink/60">
              <span className="num font-semibold text-ink">{costSharePct.toFixed(1)}%</span> of sales
            </p>
          }
        />
        <StatTile
          label="Today's volume"
          title={formatNaira(todaySales)}
          value={compactNaira(todaySales)}
          badge={
            <span className="num shrink-0 text-xs text-ink/60">
              {formatCount(todayOrders)} {todayOrders === 1 ? "order" : "orders"}
            </span>
          }
          spark={<Sparkline values={spark.map((d) => d.gmv)} />}
          footer={
            yesterdaySales > 0 ? (
              <DeltaNote pct={((todaySales - yesterdaySales) / yesterdaySales) * 100} versus="all of yesterday" />
            ) : (
              <p className="text-xs text-ink/60">No sales yesterday</p>
            )
          }
        />
      </div>

      <dl className="surface grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-4">
        {[
          ["Profit today", formatNaira(data.todayProfit ?? 0, { compact: true })],
          ["Profit per order", formatNaira(data.avgProfitPerOrder ?? 0, { compact: true })],
          ["Delivered orders", formatCount(data.orders)],
          ["Success rate", `${data.successRate.toFixed(1)}%`],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5 bg-card px-4 py-3 lg:flex-row lg:items-baseline lg:justify-between lg:px-5">
            <dt className="text-xs text-ink/60">{label}</dt>
            <dd className="num text-base font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <AdminSpreadChart daily={daily} className="xl:col-span-8" />

        <AdminPanel
          title="Provider health"
          description={rails.length ? `${formatNaira(totalFloatNgn, { compact: true })} total balance` : undefined}
          actions={<PanelLink href="/admin/providers">Manage</PanelLink>}
          className="xl:col-span-4"
          bodyClassName="flex flex-col !px-0 !pb-0 !pt-2"
        >
          {rails.length === 0 ? (
            <EmptyState
              icon="server"
              title="No health data yet"
              message="Run a health check on the providers page to see balances and response times here."
              action={
                <ButtonLink href="/admin/providers" variant="soft" size="sm" className="h-11 lg:h-9">
                  Check providers
                </ButtonLink>
              }
              className="flex-1"
            />
          ) : (
            <ul className="flex-1">
              {rails.slice(0, 6).map((rail) => (
                <li key={rail.id}>
                  <div className="list-row !px-4 lg:!px-5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{rail.label}</p>
                      <p className="num truncate text-xs text-ink/60">
                        {ROLE_LABELS[rail.role]}
                        {rail.latencyMs != null ? ` · ${rail.latencyMs} ms` : ""}
                        {rail.planCount > 0 ? ` · ${rail.planCount} plans` : ` · ${rail.domains.join(", ")}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="num text-[13px] font-semibold text-ink">
                        {rail.balanceNgn != null
                          ? formatNaira(rail.balanceNgn, { compact: true })
                          : "No balance"}
                      </span>
                      <StatusBadge status={rail.status} size="xs" />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="num border-t border-line px-4 py-3 text-xs text-ink/60 lg:px-5">
            {formatCount(data.railSummary?.totalPlansCached ?? 0)} data plans cached
          </p>
        </AdminPanel>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <AdminPanel
          title="Service mix"
          description={`Share of sales, last ${data.windowDays} days`}
          actions={<PanelLink href="/admin/analytics">Analytics</PanelLink>}
          className="md:col-span-2 xl:col-span-4"
        >
          {serviceMix.length ? (
            <ShareBar parts={serviceMix} format={compactNaira} />
          ) : (
            <EmptyState icon="chart" title="No sales yet" message="Delivered orders will appear here." />
          )}
        </AdminPanel>

        <AdminPanel
          title="Open disputes"
          actions={<PanelLink href="/admin/disputes">Review</PanelLink>}
          className="xl:col-span-4"
        >
          {openDisputes > 0 ? (
            <Link href="/admin/disputes" className="flex h-full items-center gap-4 rounded-control bg-warning-soft p-4">
              <span className="num text-4xl font-bold leading-none text-warning">{openDisputes}</span>
              <span className="text-[13px] text-ink">
                {openDisputes === 1 ? "dispute is" : "disputes are"} waiting for a decision from your team.
              </span>
            </Link>
          ) : (
            <EmptyState icon="check-circle" title="No open disputes" message="New complaints will show up here." />
          )}
        </AdminPanel>

        <AdminPanel title="Quick links" className="xl:col-span-4" bodyClassName="!px-0 !pb-1 !pt-2">
          <ul>
            {(
              [
                ["/admin/users", "users", "Customers", `${formatCount(data.users)} accounts · ${formatCount(data.agents)} agents`],
                ["/admin/rates", "tag", "Prices", "What you pay, charge and keep"],
                ["/admin/providers", "server", "Providers", `${formatNaira(totalFloatNgn, { compact: true })} balance`],
              ] as [string, IconName, string, string][]
            ).map(([href, icon, label, hint]) => (
              <li key={href}>
                <Link href={href} className="list-row !px-4 lg:!px-5">
                  <span className="icon-tile" aria-hidden>
                    <Icon name={icon} size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{label}</span>
                    <span className="num block truncate text-xs text-ink/60">{hint}</span>
                  </span>
                  <Icon name="chevron-right" size={16} className="shrink-0 text-ink/45" />
                </Link>
              </li>
            ))}
          </ul>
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
                      <span className="num block truncate text-xs text-ink/60">
                        {maskPhoneShort(t.phone)}
                        {t.wholesaler ? ` · ${wholesalerLabel(t.wholesaler)}` : ""}
                      </span>
                      {t.profit != null ? (
                        <span className={cn("num block text-xs", t.profit > 0 ? "text-success" : t.profit < 0 ? "text-danger" : "text-ink/60")}>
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

            <div role="region" aria-labelledby="recent-orders" tabIndex={0} className="hidden overflow-x-auto xl:block">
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
                      <td className={cn("amount num font-semibold", (t.profit ?? 0) > 0 ? "text-success" : (t.profit ?? 0) < 0 ? "text-danger" : "text-ink/60")}>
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
