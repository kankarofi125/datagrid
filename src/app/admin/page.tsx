"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { formatNaira } from "@/lib/money";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { cn } from "@/lib/cn";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { useRealtimeRefresh } from "@/hooks/useRealtime";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { ButtonLink } from "@/components/ui/Button";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";

type Analytics = {
  gmv: number;
  revenue: number;
  netProfit?: number;
  cost: number;
  marginPct?: number;
  todayProfit?: number;
  todayOrders?: number;
  orders: number;
  failed: number;
  successRate: number;
  users: number;
  agents: number;
  byService: Record<
    string,
    { count: number; gmv: number; cost?: number; profit?: number; marginPct?: number }
  >;
  networks: { code: string; status: string; uptimePct: number }[];
  providers: { code: string; isActive: boolean; successRate: number; role: string }[];
  recent: {
    orderRef: string;
    service: string;
    status: string;
    amount: number;
    cost?: number | null;
    profit?: number | null;
    phone: string | null;
    createdAt: string;
  }[];
};

const QUICK = [
  { href: "/admin/analytics", label: "Analytics", mono: "CHARTS", tone: "deep" as const },
  { href: "/admin/transactions", label: "Transactions", mono: "LEDGER", tone: "paper" as const },
  { href: "/admin/users", label: "Users", mono: "PEOPLE", tone: "paper" as const },
  { href: "/admin/services", label: "Services", mono: "CATALOG", tone: "paper" as const },
  { href: "/admin/gateways", label: "Gateways", mono: "PAY", tone: "amber" as const },
  { href: "/admin/integrations", label: "Integrations", mono: "RAILS", tone: "paper" as const },
];

export default function AdminCommandPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(() => {
    setLoadError(false);
    fetch("/api/admin/analytics?days=30")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(setData)
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => load());
    return () => cancelAnimationFrame(frame);
  }, [load]);

  useRealtimeRefresh("admin:ops", load, ["tx:delivered", "invalidate"]);

  if (loadError && !data) {
    return (
      <LoadFailure
        title="Control room could not load"
        message="Check your session or connection and try again."
        onRetry={load}
      />
    );
  }

  if (!data) {
    return <SkeletonPage variant="admin" />;
  }

  return (
    <div className="space-y-4 lg:space-y-6">
      <AdminPageHeader
        kicker="ERP · COMMAND"
        title="CONTROL ROOM."
        description="Jump board — open modules, glance KPIs, watch the latest orders."
        actions={
          <ButtonLink
            href="/admin/analytics"
            size="sm"
            className="font-mono-num text-[10px] tracking-wide"
          >
            FULL ANALYTICS →
          </ButtonLink>
        }
      />

      <MobileOnly>
        <div className="space-y-3">
          <div className="wallet-card overflow-hidden rounded-[22px] border border-white/10 text-paper">
            <div className="grid grid-cols-2 gap-px bg-white/10">
              {[
                ["NET PROFIT 30D", data.netProfit ?? data.revenue],
                ["SALES (GMV)", data.gmv],
                ["PROVIDER COST", data.cost],
                ["TODAY PROFIT", data.todayProfit ?? 0],
              ].map(([k, v]) => (
                <div key={String(k)} className="min-w-0 bg-green-deep/85 px-3.5 py-3.5">
                  <p className="font-mono-num text-[10px] font-semibold tracking-wider text-amber">
                    {k}
                  </p>
                  <BalanceAmount
                    amount={Number(v)}
                    compact
                    variant="card"
                    className="mt-1 text-paper"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {QUICK.map((q) => (
              <Link
                key={q.href}
                href={q.href}
                className={cn(
                  "pressable rounded-2xl border px-3.5 py-3.5 shadow-sm",
                  q.tone === "deep" && "wallet-card border-white/10 text-paper",
                  q.tone === "amber" && "border-amber/30 bg-amber text-[#241602]",
                  q.tone === "paper" && "border-line bg-white text-ink"
                )}
              >
                <p
                  className={cn(
                    "font-mono-num text-[10px] font-semibold tracking-wider",
                    q.tone === "deep" ? "text-amber" : "text-ink/50",
                    q.tone === "amber" && "text-[#241602]/65"
                  )}
                >
                  {q.mono}
                </p>
                <p className="mt-1 text-sm font-bold">{q.label}</p>
              </Link>
            ))}
          </div>

          <div className="surface overflow-hidden">
            <div className="flex items-center justify-between border-b border-line bg-paper/75 px-3.5 py-2.5">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/55">
                Recent orders
              </p>
              <Link href="/admin/transactions" className="font-mono-num text-[10px] font-semibold text-green">
                ALL →
              </Link>
            </div>
            <ul>
              {data.recent.slice(0, 6).map((t, i) => (
                <li
                  key={t.orderRef}
                  className={cn(i > 0 && "border-t border-line")}
                >
                  <Link
                    href={`/admin/transactions/${t.orderRef}`}
                    className="flex min-h-[58px] items-center justify-between gap-2 px-3.5 py-2.5 transition hover:bg-paper/60"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-[13px] font-semibold text-ink">
                          {formatServiceLabel(t.service)}
                        </p>
                        <StatusBadge status={t.status} size="xs" />
                      </div>
                      <p className="font-mono-num mt-0.5 truncate text-[10px] text-ink/52">
                        {t.orderRef}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono-num text-[13px] font-semibold text-ink tabular-nums">
                        {formatNaira(t.amount, { compact: true })}
                      </p>
                      {t.profit != null && (
                        <p
                          className={cn(
                            "font-mono-num text-[10px] font-bold tabular-nums",
                            t.profit >= 0 ? "text-green" : "text-danger"
                          )}
                        >
                          {t.profit >= 0 ? "+" : "−"}
                          {formatNaira(Math.abs(t.profit), { compact: true })}
                        </p>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </MobileOnly>

      <DesktopOnly>
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="wallet-card overflow-hidden rounded-[22px] border border-white/10 p-6 text-paper lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-amber">
                  30-day net profit (spread)
                </p>
                {data.marginPct != null && (
                  <span className="font-mono-num rounded-full border border-amber/30 bg-amber/15 px-2.5 py-0.5 text-[10px] font-bold text-amber">
                    {data.marginPct.toFixed(1)}% margin
                  </span>
                )}
              </div>
              <BalanceAmount
                amount={data.netProfit ?? data.revenue}
                className="mt-3 text-paper"
              />
              <p className="mt-2.5 text-sm text-paper/75">
                Sales {formatNaira(data.gmv, { compact: true })} − Cost{" "}
                {formatNaira(data.cost, { compact: true })} ·{" "}
                {data.successRate.toFixed(1)}% success
              </p>
              <Link
                href="/admin/analytics"
                className="mt-5 inline-flex font-mono-num text-[11px] font-semibold tracking-wide text-amber hover:underline"
              >
                VIEW PER-TRANSACTION PROFIT →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:col-span-7 sm:grid-cols-3">
              {[
                ["CUSTOMER SALES", formatNaira(data.gmv, { compact: true }), "paper"],
                ["PROVIDER COST", formatNaira(data.cost, { compact: true }), "paper"],
                ["TODAY PROFIT", formatNaira(data.todayProfit ?? 0, { compact: true }), "amber"],
                ["DELIVERED TX", data.orders.toLocaleString("en-NG"), "paper"],
                ["USERS", `${data.users} (${data.agents} agents)`, "paper"],
                ["FAILED", String(data.failed), "danger"],
              ].map(([k, v, tone]) => (
                <div
                  key={k}
                  className={cn(
                    "min-w-0 overflow-hidden rounded-2xl border p-4 shadow-[0_12px_30px_-24px_rgba(14,33,26,.35)]",
                    tone === "paper" && "border-line bg-white",
                    tone === "amber" && "border-amber/35 bg-amber/18",
                    tone === "danger" && "border-danger/25 bg-danger/[0.06]"
                  )}
                >
                  <p className="font-mono-num text-[10px] font-semibold tracking-widest text-ink/55">
                    {k}
                  </p>
                  <p
                    className={cn(
                      "mt-1.5 truncate font-mono-num text-xl font-bold tabular-nums",
                      tone === "danger" && "text-danger"
                    )}
                  >
                    {v}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="font-mono-num mb-3 text-[11px] font-semibold tracking-widest text-ink/55">
              MODULES
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {QUICK.map((q) => (
                <Link
                  key={q.href}
                  href={q.href}
                  className={cn(
                    "group rounded-2xl border p-5 shadow-[0_14px_32px_-26px_rgba(14,33,26,.38)] transition duration-200 hover:-translate-y-0.5",
                    q.tone === "deep" && "wallet-card border-white/10 text-paper",
                    q.tone === "amber" && "border-amber/40 bg-amber text-[#241602]",
                    q.tone === "paper" && "border-line bg-white hover:border-green/35"
                  )}
                >
                  <p
                    className={cn(
                      "font-mono-num text-[10px] font-semibold tracking-widest",
                      q.tone === "deep" ? "text-amber" : "text-ink/50",
                      q.tone === "amber" && "text-[#241602]/65"
                    )}
                  >
                    {q.mono}
                  </p>
                  <p className="mt-2 text-lg font-bold">{q.label}</p>
                  <p
                    className={cn(
                      "mt-3 font-mono-num text-[10px] font-semibold tracking-wide transition group-hover:translate-x-0.5",
                      q.tone === "deep"
                        ? "text-amber"
                        : q.tone === "amber"
                          ? "text-[#241602]"
                          : "text-green"
                    )}
                  >
                    OPEN →
                  </p>
                </Link>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="surface p-5">
              <h2 className="font-mono-num mb-3 text-[11px] font-semibold tracking-widest text-ink/55">
                BY SERVICE
              </h2>
              <ul className="divide-y divide-line">
                {Object.entries(data.byService).map(([k, v]) => (
                  <li key={k} className="flex min-w-0 justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0 truncate font-semibold text-ink">
                      {formatServiceLabel(k)}
                    </span>
                    <span className="shrink-0 font-mono-num text-xs font-medium text-ink/65 tabular-nums">
                      {v.count} · {formatNaira(v.gmv, { compact: true })}
                      {v.profit != null && (
                        <strong className="ml-2 text-green">
                          +{formatNaira(v.profit, { compact: true })}
                        </strong>
                      )}
                    </span>
                  </li>
                ))}
                {Object.keys(data.byService).length === 0 && (
                  <li className="py-4 text-sm text-ink/55">No delivered orders yet</li>
                )}
              </ul>
            </section>
            <section className="surface p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-mono-num text-[11px] font-semibold tracking-widest text-ink/55">
                  RECENT ORDERS
                </h2>
                <Link href="/admin/transactions" className="font-mono-num text-[10px] font-semibold text-green hover:underline">
                  ALL →
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <tbody>
                    {data.recent.slice(0, 8).map((t) => (
                      <tr key={t.orderRef} className="border-b border-line last:border-0 hover:bg-paper/65">
                        <td className="py-2.5 font-semibold text-ink">
                          <Link
                            href={`/admin/transactions/${t.orderRef}`}
                            className="hover:text-green hover:underline"
                          >
                            {formatServiceLabel(t.service)}
                          </Link>
                        </td>
                        <td className="py-2.5">
                          <StatusBadge status={t.status} size="xs" />
                        </td>
                        <td className="font-mono-num py-2.5 text-right tabular-nums">
                          <span className="font-semibold text-ink">
                            {formatNaira(t.amount, { compact: true })}
                          </span>
                          {t.profit != null && (
                            <span
                              className={cn(
                                "ml-2 text-[11px] font-bold",
                                t.profit >= 0 ? "text-green" : "text-danger"
                              )}
                            >
                              {t.profit >= 0 ? "+" : "−"}
                              {formatNaira(Math.abs(t.profit), { compact: true })}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      </DesktopOnly>
    </div>
  );
}
