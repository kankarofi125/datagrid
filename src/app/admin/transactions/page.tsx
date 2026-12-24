"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { formatCount, wholesalerLabel } from "@/components/admin/format";
import { ChipFilter, FilterBar, LoadError, SearchForm, TABLE_SCROLL, TableSkeleton } from "@/components/admin/tables";
import { EmptyState, ServiceTile, ROWS_IN } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Select } from "@/components/ui/Select";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { useEntrance } from "@/components/buy/useEntrance";

const STATUSES = ["PENDING", "PROCESSING", "DELIVERED", "FAILED", "REFUNDED"];
const SERVICES = ["DATA", "AIRTIME", "ELECTRICITY", "CABLE", "EXAM_PIN", "WALLET_FUND"];
/** The API returns at most this many, newest first. */
const PAGE_LIMIT = 40;

const statusLabel = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

function profitTone(profit: number) {
  return profit > 0 ? "text-success" : profit < 0 ? "text-danger" : "text-ink/65";
}

function signed(amount: number) {
  return `${amount > 0 ? "+" : amount < 0 ? "−" : ""}${formatNaira(Math.abs(amount))}`;
}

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
  const router = useRouter();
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
    const params = new URLSearchParams(window.location.search);
    const urlQ = params.get("q")?.trim();
    const asked = params.get("status") ?? "";
    const urlStatus = STATUSES.includes(asked) ? asked : "";
    if (urlQ || urlStatus) {
      const frame = requestAnimationFrame(() => {
        if (urlQ) {
          setQueryInput(urlQ);
          setQ(urlQ);
        }
        if (urlStatus) setStatus(urlStatus);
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

  const rowsKey = loading ? "" : `${q}|${status}|${service}`;
  const rowsIn = useEntrance(rowsKey) ? ROWS_IN : undefined;

  const statusKeys = [
    ...STATUSES,
    ...Object.keys(statusCounts).filter((s) => !STATUSES.includes(s)),
  ];
  const filtered = Boolean(q || status || service);

  function clearFilters() {
    setQueryInput("");
    setQ("");
    setStatus("");
    setService("");
  }

  return (
    <div className="rise-group space-y-gutter">
      <AdminPageHeader title="Transactions" />

      <FilterBar>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchForm
            value={queryInput}
            onChange={setQueryInput}
            onSearch={() => setQ(queryInput.trim())}
            label="Search transactions"
            placeholder="Order reference or phone"
            className="sm:flex-1 lg:max-w-md"
          />
          <Select
            aria-label="Service"
            value={service}
            onChange={(e) => setService(e.target.value)}
            fieldSize="sm"
            wrapperClassName="sm:w-48"
            className="h-11! lg:h-10!"
          >
            <option value="">All services</option>
            {SERVICES.map((s) => (
              <option key={s} value={s}>
                {formatServiceLabel(s)}
              </option>
            ))}
          </Select>
          <Button variant="soft" size="sm" className="h-11 sm:ml-auto lg:h-10" onClick={() => load(true)}>
            <Icon name="refresh" size={16} />
            Refresh
          </Button>
        </div>
        <ChipFilter
          label="Status"
          value={status}
          onChange={(s) => setStatus(status === s ? "" : s)}
          options={[
            { value: "", label: "All" },
            ...statusKeys.map((s) => ({
              value: s,
              label: statusLabel(s),
              count: statusCounts[s] ?? 0,
            })),
          ]}
        />
      </FilterBar>

      {loading ? (
        <TableSkeleton />
      ) : loadError ? (
        <LoadError
          title="Transactions could not load"
          message="Check your connection and try again."
          onRetry={() => load(true)}
        />
      ) : rows.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon="receipt"
            title={filtered ? "No matching transactions" : "No transactions yet"}
            message={filtered ? "Try a different reference, status or service." : "Orders will appear here."}
            action={
              filtered ? (
                <Button variant="ghost" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : null
            }
          />
        </div>
      ) : (
        <>
          <ul className={cn("surface animate-none! overflow-hidden xl:hidden", rowsIn)}>
            {rows.map((t) => (
              <li key={t.id}>
                <Link href={`/admin/transactions/${t.orderRef}`} className="list-row items-start! !px-3.5 py-3">
                  <ServiceTile service={t.service} networkCode={t.networkCode} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">
                      {formatServiceLabel(t.service)}
                    </span>
                    <span className="num block truncate text-xs text-ink/65">
                      {t.phone || "Wallet"}
                      {t.wholesaler || t.providerCode
                        ? ` · ${wholesalerLabel(t.wholesaler || t.providerCode || "")}`
                        : ""}
                    </span>
                    <span className="num block truncate text-xs text-ink/65">{t.orderRef}</span>
                    <span className="num block truncate text-xs text-ink/65">
                      {formatNigeriaDateTime(t.createdAt)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="num text-[13px] font-semibold text-ink">{formatNaira(t.amount)}</span>
                    <StatusBadge status={t.status} size="xs" />
                    {t.profit !== null ? (
                      <span className={cn("num text-xs font-medium", profitTone(t.profit))}>
                        Profit {signed(t.profit)}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div
            role="region"
            aria-label="Transactions"
            tabIndex={0}
            className={cn("surface animate-none! hidden xl:block", TABLE_SCROLL)}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Service</th>
                  <th scope="col">Recipient</th>
                  <th scope="col">Provider</th>
                  <th scope="col" className="amount">Paid</th>
                  <th scope="col" className="amount">Cost</th>
                  <th scope="col" className="amount">Profit</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody className={rowsIn}>
                {rows.map((t) => (
                  <tr
                    key={t.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/admin/transactions/${t.orderRef}`)}
                  >
                    <td className="whitespace-nowrap">
                      <Link
                        href={`/admin/transactions/${t.orderRef}`}
                        onClick={(e) => e.stopPropagation()}
                        className="num block font-semibold text-ink hover:text-brand"
                      >
                        {t.orderRef}
                      </Link>
                      <span className="num block text-xs text-ink/65">
                        {formatNigeriaDateTime(t.createdAt)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="flex items-center gap-2.5">
                        <ServiceTile service={t.service} networkCode={t.networkCode} />
                        {formatServiceLabel(t.service)}
                      </span>
                    </td>
                    <td className="num whitespace-nowrap">{t.phone || "—"}</td>
                    <td className="whitespace-nowrap">
                      {t.wholesaler || t.providerCode
                        ? wholesalerLabel(t.wholesaler || t.providerCode || "")
                        : "—"}
                    </td>
                    <td className="amount num font-semibold">{formatNaira(t.amount)}</td>
                    <td className="amount num text-ink/72">{t.cost !== null ? formatNaira(t.cost) : "—"}</td>
                    <td className={cn("amount num font-semibold", profitTone(t.profit ?? 0))}>
                      {t.profit !== null ? signed(t.profit) : "—"}
                    </td>
                    <td><StatusBadge status={t.status} size="xs" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="px-1 text-xs text-ink/65">
            {rows.length >= PAGE_LIMIT
              ? `Showing the latest ${PAGE_LIMIT}. Search or filter to find older orders.`
              : `${formatCount(rows.length)} ${rows.length === 1 ? "transaction" : "transactions"}`}
          </p>
        </>
      )}
    </div>
  );
}
