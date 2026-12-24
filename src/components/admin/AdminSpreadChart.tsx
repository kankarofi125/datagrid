"use client";

import { useMemo, useState } from "react";
import { TrendChart, type ChartSeries } from "@/components/admin/charts";
import { compactNaira, formatCount, formatDayKey } from "@/components/admin/format";
import { AdminPanel, SegmentedControl } from "@/components/admin/ui";
import { formatNaira } from "@/lib/money";

export type DailySpreadPoint = {
  date: string;
  label: string;
  gmv: number;
  cost: number;
  revenue: number;
  orders: number;
  failed: number;
};

type ChartMode = "profit" | "sales" | "margin";

const DESCRIPTIONS: Record<ChartMode, string> = {
  profit: "Net profit per day, after provider cost and referral payouts",
  sales: "What customers paid and what providers charged, per day",
  margin: "Net profit as a share of each day's sales",
};

/** The overview's performance chart with its view switch. */
export function AdminSpreadChart({
  daily,
  className,
}: {
  daily: DailySpreadPoint[];
  className?: string;
}) {
  const [mode, setMode] = useState<ChartMode>("profit");

  const points = useMemo(
    () => daily.map((d) => ({ key: d.date, label: formatDayKey(d.date), fullLabel: formatDayKey(d.date, true) })),
    [daily]
  );
  const series: ChartSeries[] =
    mode === "profit"
      ? [{ label: "Net profit", color: "var(--chart-1)", values: daily.map((d) => d.revenue) }]
      : mode === "sales"
        ? [
            { label: "Sales", color: "var(--chart-1)", values: daily.map((d) => d.gmv) },
            { label: "Provider cost", color: "var(--chart-2)", values: daily.map((d) => d.cost) },
          ]
        : [{ label: "Margin", color: "var(--chart-1)", values: daily.map((d) => (d.gmv > 0 ? (d.revenue / d.gmv) * 100 : null)) }];

  const isPct = mode === "margin";

  return (
    <AdminPanel
      title="Performance"
      description={DESCRIPTIONS[mode]}
      className={className}
      actions={
        <SegmentedControl
          label="Chart view"
          value={mode}
          onChange={setMode}
          options={[
            { value: "profit", label: "Net profit" },
            { value: "sales", label: "Sales and cost" },
            { value: "margin", label: "Margin" },
          ]}
        />
      }
    >
      <TrendChart
        points={points}
        series={series}
        height={280}
        ariaLabel={DESCRIPTIONS[mode]}
        format={isPct ? (v) => `${v.toFixed(1)}%` : (v) => formatNaira(v)}
        axisFormat={isPct ? (v) => `${v}%` : compactNaira}
        extra={[{ label: "Delivered", values: daily.map((d) => formatCount(d.orders)) }]}
        emptyLabel="No delivered orders in this period"
      />
    </AdminPanel>
  );
}
