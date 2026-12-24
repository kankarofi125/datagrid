"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { ChipFilter, ConfirmDialog, type ConfirmRequest, Fact, FilterBar, LoadError, Notice, PageSkeleton, TABLE_SCROLL } from "@/components/admin/tables";
import { EmptyState, ServiceTile, ROWS_IN } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { useEntrance } from "@/components/buy/useEntrance";

type Dispute = {
  id: string;
  reason: string;
  status: string;
  userPhone: string;
  orderRef: string;
  amount: number;
  /** What "Resolve with refund" would pay right now. */
  refundable: number;
  service: string;
  createdAt: string;
  txStatus?: string;
  resolution?: string | null;
};

/** Orders that should have been paid back by themselves. */
const ENDED = ["FAILED", "REFUNDED", "CANCELLED"];
const isOpenStatus = (status: string) => status === "OPEN" || status === "INVESTIGATING";

export default function AdminDisputesPage() {
  const { runBlocking } = useBlockingLoader();
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [orderRef, setOrderRef] = useState("");
  const [reason, setReason] = useState("Customer complaint");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();
  const [filter, setFilter] = useState<"ALL" | "OPEN" | "CLOSED">("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  function load() {
    setLoadError(false);
    return fetch("/api/admin/disputes")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setDisputes(d.disputes || []))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => void load());
    return () => cancelAnimationFrame(frame);
  }, []);

  function openDispute() {
    start(async () => {
      setError(null);
      setMsg(null);
      const res = await fetch("/api/admin/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open", orderRef, reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not open dispute");
        return;
      }
      setCreating(false);
      setMsg("Dispute opened");
      load();
    });
  }

  function resolve(id: string, refund: boolean) {
    start(async () => {
      await runBlocking(async () => {
        setError(null);
        setMsg(null);
        const res = await fetch("/api/admin/disputes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id,
            status: "RESOLVED",
            refund,
            resolution: refund ? "Refunded to wallet" : "Resolved without refund",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || "Could not update dispute");
          // Someone else, or the automatic checks, can have changed the order since this list was read.
          if (res.status === 409) await load();
          return;
        }
        if (data.refunded) setMsg(`${formatNaira(data.amount)} is back in the customer's wallet`);
        await load();
      });
    });
  }

  const rowsKey = loading ? "" : filter;
  const rowsIn = useEntrance(rowsKey) ? ROWS_IN : undefined;

  if (loading) {
    return <PageSkeleton rows={4} chips />;
  }

  if (loadError) {
    return (
      <LoadError
        title="Disputes could not load"
        message="Check your connection and try again."
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }

  const openCount = disputes.filter((d) => isOpenStatus(d.status)).length;
  const visible = disputes.filter((d) =>
    filter === "ALL" ? true : filter === "OPEN" ? isOpenStatus(d.status) : !isOpenStatus(d.status)
  );
  const selected = disputes.find((d) => d.id === selectedId) ?? null;

  function askResolve(d: Dispute, refund: boolean) {
    setConfirm(
      refund
        ? {
            title: "Resolve with refund?",
            message: `${formatNaira(d.refundable)} goes back to the wallet of ${d.userPhone} for order ${d.orderRef}. The dispute is closed.${
              ENDED.includes(d.txStatus ?? "")
                ? " This order ended without paying the customer back. If a wallet adjustment already covered it, resolve without refund instead."
                : ""
            }`,
            confirmLabel: `Refund ${formatNaira(d.refundable)}`,
            onConfirm: () => resolve(d.id, true),
          }
        : {
            title: "Resolve without refund?",
            message: `The dispute on order ${d.orderRef} (${formatNaira(d.amount)}, ${d.userPhone}) is closed. No money moves.`,
            confirmLabel: "Resolve without refund",
            onConfirm: () => resolve(d.id, false),
          }
    );
  }

  function review(id: string) {
    setError(null);
    setSelectedId(id);
  }

  return (
    <div className="rise-group space-y-gutter">
      <AdminPageHeader
        title="Disputes"
        actions={
          <Button
            size="sm"
            className="max-lg:h-11"
            onClick={() => {
              setError(null);
              setCreating(true);
            }}
          >
            <Icon name="plus" size={16} />
            Open a dispute
          </Button>
        }
      />

      <FilterBar>
        <ChipFilter
          label="Dispute status"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "ALL", label: "All", count: disputes.length },
            { value: "OPEN", label: "Needs action", count: openCount },
            { value: "CLOSED", label: "Closed", count: disputes.length - openCount },
          ]}
        />
      </FilterBar>
      <Notice tone="success">{msg}</Notice>

      {visible.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon="shield"
            title={disputes.length === 0 ? "No disputes" : "Nothing in this filter"}
            message={disputes.length === 0 ? "Disputed orders appear here." : undefined}
            action={
              disputes.length > 0 ? (
                <Button variant="soft" onClick={() => setFilter("ALL")}>
                  Show all
                </Button>
              ) : null
            }
          />
        </div>
      ) : (
        <>
          <ul key={rowsKey} className={cn("surface animate-none! overflow-hidden xl:hidden", rowsIn)}>
            {visible.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => review(d.id)} className="list-row w-full items-start! !px-3.5 py-3 text-left">
                  <ServiceTile service={d.service} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{d.reason}</span>
                    <span className="num block truncate text-xs text-ink/65">
                      {d.userPhone} · {d.orderRef}
                    </span>
                    <span className="num block truncate text-xs text-ink/65">
                      {formatNigeriaDateTime(d.createdAt)}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="num text-[13px] font-semibold text-ink">{formatNaira(d.amount)}</span>
                    <StatusBadge status={d.status} size="xs" />
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div role="region" aria-label="Dispute queue" tabIndex={0} className={cn("surface animate-none! hidden xl:block", TABLE_SCROLL)}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Complaint</th>
                  <th scope="col" className="amount">Amount</th>
                  <th scope="col">Opened</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="amount">Actions</th>
                </tr>
              </thead>
              <tbody key={rowsKey} className={rowsIn}>
                {visible.map((d) => (
                  <tr key={d.id} className="cursor-pointer" onClick={() => review(d.id)}>
                    <td className="whitespace-nowrap">
                      <span className="flex items-center gap-2.5">
                        <ServiceTile service={d.service} />
                        <span className="num font-semibold">{d.orderRef}</span>
                      </span>
                    </td>
                    <td className="num whitespace-nowrap">{d.userPhone}</td>
                    <td className="max-w-[240px] truncate">{d.reason}</td>
                    <td className="amount num font-semibold">{formatNaira(d.amount)}</td>
                    <td className="num whitespace-nowrap text-ink/72">{formatNigeriaDateTime(d.createdAt)}</td>
                    <td><StatusBadge status={d.status} size="xs" /></td>
                    <td className="amount">
                      <Button
                        size="sm"
                        variant="soft"
                        className="xl:h-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          review(d.id);
                        }}
                      >
                        {isOpenStatus(d.status) ? "Resolve" : "View"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Sheet open={creating} onClose={() => setCreating(false)} title="Open a dispute">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            openDispute();
          }}
        >
          <Input
            id="dispute-order-ref"
            label="Order reference"
            placeholder="DG-…"
            mono
            value={orderRef}
            onChange={(e) => setOrderRef(e.target.value)}
          />
          <Input id="dispute-reason" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Notice tone="danger">{error}</Notice>
          <Button type="submit" fullWidth disabled={pending}>
            Open dispute
          </Button>
        </form>
      </Sheet>

      <Sheet open={selected !== null} onClose={() => setSelectedId(null)} title="Dispute">
        {selected ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="num display text-[32px] text-ink">{formatNaira(selected.amount)}</p>
              <StatusBadge status={selected.status} />
            </div>
            <p className="break-words rounded-control bg-well px-3.5 py-3 text-[13px] text-ink">{selected.reason}</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
              <Fact
                label="Order"
                value={
                  <a href={`/admin/transactions/${selected.orderRef}`} className="num break-all font-semibold text-brand hover:text-brand-hover">
                    {selected.orderRef}
                  </a>
                }
              />
              <Fact label="Customer" value={selected.userPhone} num />
              <Fact label="Service" value={formatServiceLabel(selected.service)} />
              <Fact
                label="Order status"
                value={selected.txStatus ? <StatusBadge status={selected.txStatus} size="xs" /> : "—"}
              />
              <Fact label="Opened" value={formatNigeriaDateTime(selected.createdAt)} num />
              <Fact label="Resolution" value={selected.resolution || "Not resolved yet"} />
            </dl>
            <Notice tone="danger">{error}</Notice>
            {isOpenStatus(selected.status) && (
              <div className="space-y-2">
                {selected.refundable > 0 ? null : (
                  <Notice tone="warning">
                    <span id="refund-blocked">
                      Nothing is owed on this order: the wallet was never charged for it, or the money
                      is already back. Resolve it without a refund.
                    </span>
                  </Notice>
                )}
                <Button
                  fullWidth
                  onClick={() => askResolve(selected, true)}
                  disabled={pending || !(selected.refundable > 0)}
                  aria-describedby={selected.refundable > 0 ? undefined : "refund-blocked"}
                >
                  Resolve with refund
                </Button>
                <Button fullWidth variant="soft" onClick={() => askResolve(selected, false)} disabled={pending}>
                  Resolve without refund
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </Sheet>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
