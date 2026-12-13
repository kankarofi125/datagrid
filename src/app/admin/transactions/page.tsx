"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { formatNaira } from "@/lib/money";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { SearchField } from "@/components/ui/SearchField";
import { Select } from "@/components/ui/Select";
import { Card } from "@/components/ui/Card";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";

type Tx = {
  id: string;
  orderRef: string;
  service: string;
  status: string;
  amount: number;
  phone: string | null;
  networkCode: string | null;
  providerCode: string | null;
  createdAt: string;
};

export default function AdminTransactionsPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [rows, setRows] = useState<Tx[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [q, setQ] = useState("");
  const [queryInput, setQueryInput] = useState("");
  const [status, setStatus] = useState("");
  const [service, setService] = useState("");

  const load = useCallback((isInitial = false) => {
    if (isInitial) setLoading(true);
    setLoadError(false);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (service) params.set("service", service);
    fetch(`/api/admin/transactions?${params}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        setRows(d.transactions || []);
        setStatusCounts(d.statusCounts || {});
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, [q, status, service]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => load(true));
    return () => cancelAnimationFrame(frame);
  }, [load]);

  const filters = (
    <div className="flex flex-wrap items-end gap-2">
      <SearchField
        value={queryInput}
        onChange={setQueryInput}
        onSearch={() => setQ(queryInput.trim())}
        placeholder="Ref or phone"
        className="min-w-[260px] flex-1"
      />
      <Select
        label="Status"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="min-w-36"
        mono
      >
          <option value="">All</option>
          {["PENDING", "PROCESSING", "DELIVERED", "FAILED", "REFUNDED"].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
      </Select>
      <Select
        label="Service"
        value={service}
        onChange={(e) => setService(e.target.value)}
        className="min-w-40"
        mono
      >
          <option value="">All</option>
          {["DATA", "AIRTIME", "ELECTRICITY", "CABLE", "EXAM_PIN", "WALLET_FUND"].map(
            (s) => (
              <option key={s} value={s}>
                {s}
              </option>
            )
          )}
      </Select>
    </div>
  );

  if (loading) {
    return <SkeletonPage variant="list" />;
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Transactions could not load"
        message="Unable to load transaction ledger. Please retry."
        onRetry={() => load(true)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <AdminPageHeader
        kicker="COMMERCE"
        title="TRANSACTIONS."
        description="Search, filter, and audit every order on the grid."
      />

      <div className="flex flex-wrap gap-1.5">
        {Object.entries(statusCounts).map(([s, c]) => (
          <Button
            key={s}
            onClick={() => setStatus(status === s ? "" : s)}
            variant={status === s ? "primary" : "ghost"}
            size="sm"
            className={cn(
              "h-7 rounded-full px-2.5 font-mono-num text-[10px]",
              status === s && "bg-green/10 text-green shadow-none hover:bg-green/15"
            )}
          >
            {s} {c}
          </Button>
        ))}
      </div>

      {filters}

      <MobileOnly>
        <ul className="overflow-hidden rounded-xl border border-line bg-paper">
          {rows.map((t, i) => (
            <li
              key={t.id}
              className={cn(i > 0 && "border-t border-line")}
            >
              <Link
                href={`/history/${t.orderRef}`}
                className="flex items-center justify-between gap-2 px-3 py-2.5 transition hover:bg-white"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[12px] font-semibold">
                      {formatServiceLabel(t.service)}
                    </p>
                    <StatusBadge status={t.status} size="xs" />
                  </div>
                  <p className="font-mono-num mt-0.5 truncate text-[10px] text-ink/45">
                    {t.orderRef}
                    {t.phone ? ` · ${t.phone}` : ""}
                  </p>
                </div>
                <p className="font-mono-num shrink-0 text-[12px] font-semibold text-green tabular-nums">
                  {formatNaira(t.amount, { compact: true })}
                </p>
              </Link>
            </li>
          ))}
          {rows.length === 0 && (
            <li className="px-3 py-8 text-center text-xs text-ink/50">No matches</li>
          )}
        </ul>
      </MobileOnly>

      <DesktopOnly>
        <Card
          role="region"
          aria-label="Admin transactions ledger"
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-ink/[0.03]">
                {["REF", "SERVICE", "STATUS", "AMOUNT", "PHONE", "NET", "PROVIDER", "WHEN"].map(
                  (h) => (
                    <th
                      key={h}
                      scope="col"
                      className="font-mono-num px-3 py-2.5 text-[10px] tracking-wider text-ink/50"
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="border-b border-line last:border-0 hover:bg-ink/[0.02]">
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/history/${t.orderRef}`}
                      className="font-mono-num text-xs font-semibold text-green hover:underline"
                    >
                      {t.orderRef}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 font-medium">{formatServiceLabel(t.service)}</td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={t.status} size="xs" />
                  </td>
                  <td className="font-mono-num px-3 py-2.5 font-semibold tabular-nums">
                    {formatNaira(t.amount, { compact: true })}
                  </td>
                  <td className="font-mono-num px-3 py-2.5 text-xs">{t.phone || "—"}</td>
                  <td className="font-mono-num px-3 py-2.5 text-xs">{t.networkCode || "—"}</td>
                  <td className="font-mono-num px-3 py-2.5 text-xs">{t.providerCode || "—"}</td>
                  <td className="font-mono-num px-3 py-2.5 text-xs text-ink/50">
                    {formatNigeriaDateTime(t.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </DesktopOnly>
    </div>
  );
}
