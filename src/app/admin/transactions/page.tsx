"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { formatNaira } from "@/lib/money";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { cn } from "@/lib/cn";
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
  cost: number | null;
  profit: number | null;
  phone: string | null;
  networkCode: string | null;
  providerCode: string | null;
  wholesaler: string | null;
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

  useEffect(() => {
    if (typeof window === "undefined") return;
    const urlQ = new URLSearchParams(window.location.search).get("q")?.trim();
    if (urlQ) {
      const frame = requestAnimationFrame(() => {
        setQueryInput(urlQ);
        setQ(urlQ);
      });
      return () => cancelAnimationFrame(frame);
    }
  }, []);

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
    <div className="grid grid-cols-2 gap-2.5 lg:flex lg:items-end lg:gap-3">
      <SearchField
        value={queryInput}
        onChange={setQueryInput}
        onSearch={() => setQ(queryInput.trim())}
        placeholder="Ref or phone"
        className="col-span-2 lg:max-w-md lg:flex-1"
      />
      <Select
        label="Status"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        fieldSize="sm"
        wrapperClassName="lg:w-44"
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
        fieldSize="sm"
        wrapperClassName="lg:w-48"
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
    return <SkeletonPage variant="adminTable" />;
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
        description="Search, filter, and audit every order, provider cost, and net profit spread."
      />

      <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
        {Object.entries(statusCounts).map(([s, c]) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => setStatus(status === s ? "" : s)}
            className={cn(
              "pressable font-mono-num inline-flex min-h-8 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold transition lg:min-h-9 lg:text-xs",
              status === s
                ? "border-green/30 bg-green/12 text-green"
                : "border-line bg-white text-ink/68 hover:border-ink/25 hover:text-ink"
            )}
          >
            {s} {c}
          </button>
        ))}
      </div>

      {filters}

      <MobileOnly>
        <ul className="surface overflow-hidden">
          {rows.map((t, i) => (
            <li
              key={t.id}
              className={cn(i > 0 && "border-t border-line")}
            >
              <Link
                href={`/admin/transactions/${t.orderRef}`}
                className="flex min-h-[64px] items-center justify-between gap-3 px-3.5 py-3 transition hover:bg-paper/65"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[13px] font-semibold text-ink">
                      {formatServiceLabel(t.service)}
                      {t.networkCode ? (
                        <span className="font-mono-num ml-1.5 text-[11px] font-normal text-ink/50">
                          {t.networkCode}
                        </span>
                      ) : null}
                    </p>
                    <StatusBadge status={t.status} size="xs" />
                  </div>
                  <p className="font-mono-num mt-0.5 truncate text-[11px] text-ink/60">
                    {t.phone || "Wallet"}
                    {t.wholesaler ? ` · ${t.wholesaler}` : ""}
                  </p>
                  <p className="font-mono-num mt-0.5 truncate text-[10.5px] text-ink/45">
                    {t.orderRef} · {formatNigeriaDateTime(t.createdAt)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono-num text-[13px] font-semibold text-ink tabular-nums">
                    {formatNaira(t.amount, { compact: true })}
                  </p>
                  {t.profit !== null ? (
                    <p
                      className={cn(
                        "font-mono-num mt-0.5 text-[11px] font-semibold tabular-nums",
                        t.profit > 0
                          ? "text-green"
                          : t.profit < 0
                            ? "text-danger"
                            : "text-ink/45"
                      )}
                    >
                      {t.profit >= 0 ? "+" : ""}
                      {formatNaira(t.profit, { compact: true })} net
                    </p>
                  ) : null}
                </div>
              </Link>
            </li>
          ))}
          {rows.length === 0 && (
            <li className="px-4 py-10 text-center text-xs text-ink/55">
              No matching transactions
            </li>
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
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-ink/[0.03]">
                {[
                  { label: "REF", right: false },
                  { label: "SERVICE", right: false },
                  { label: "STATUS", right: false },
                  { label: "PAID", right: true },
                  { label: "COST", right: true },
                  { label: "PROFIT", right: true },
                  { label: "PHONE", right: false },
                  { label: "PROVIDER", right: false },
                  { label: "WHEN", right: false },
                ].map((h) => (
                  <th
                    key={h.label}
                    scope="col"
                    className={cn(
                      "font-mono-num whitespace-nowrap px-3.5 py-2.5 text-[11px] font-semibold tracking-wider text-ink/52 xl:px-4",
                      h.right && "text-right"
                    )}
                  >
                    {h.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="border-b border-line last:border-0 hover:bg-ink/[0.02]">
                  <th scope="row" className="whitespace-nowrap px-3.5 py-3 font-normal xl:px-4">
                    <Link
                      href={`/admin/transactions/${t.orderRef}`}
                      className="font-mono-num text-xs font-semibold text-green hover:underline xl:text-[13px]"
                    >
                      {t.orderRef}
                    </Link>
                  </th>
                  <td className="whitespace-nowrap px-3.5 py-3 font-medium xl:px-4">
                    <span>{formatServiceLabel(t.service)}</span>
                    {t.networkCode ? (
                      <span className="font-mono-num ml-1.5 text-[11px] text-ink/48">
                        {t.networkCode}
                      </span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-3 xl:px-4">
                    <StatusBadge status={t.status} size="xs" />
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-3.5 py-3 text-right font-semibold tabular-nums xl:px-4">
                    {formatNaira(t.amount, { compact: true })}
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-3.5 py-3 text-right text-xs text-ink/65 tabular-nums xl:px-4 xl:text-[13px]">
                    {t.cost !== null ? formatNaira(t.cost, { compact: true }) : "—"}
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-3.5 py-3 text-right text-xs font-semibold tabular-nums xl:px-4 xl:text-[13px]">
                    {t.profit !== null ? (
                      <span
                        className={cn(
                          t.profit > 0
                            ? "text-green"
                            : t.profit < 0
                              ? "text-danger"
                              : "text-ink/45"
                        )}
                      >
                        {t.profit >= 0 ? "+" : ""}
                        {formatNaira(t.profit, { compact: true })}
                      </span>
                    ) : (
                      <span className="text-ink/35">—</span>
                    )}
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-3.5 py-3 text-xs xl:px-4 xl:text-[13px]">
                    {t.phone || "—"}
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-3.5 py-3 text-xs text-ink/70 xl:px-4">
                    {t.wholesaler || t.providerCode || "—"}
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-3.5 py-3 text-xs text-ink/55 xl:px-4">
                    {formatNigeriaDateTime(t.createdAt)}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-10 text-center text-sm text-ink/55"
                  >
                    No matching transactions
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </DesktopOnly>
    </div>
  );
}
