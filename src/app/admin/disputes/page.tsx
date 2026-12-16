"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { formatNaira } from "@/lib/money";
import { Card } from "@/components/ui/Card";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";

type Dispute = {
  id: string;
  reason: string;
  status: string;
  userPhone: string;
  orderRef: string;
  amount: number;
  service: string;
  createdAt: string;
};

export default function AdminDisputesPage() {
  const { runBlocking } = useBlockingLoader();
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [orderRef, setOrderRef] = useState("");
  const [reason, setReason] = useState("Customer complaint");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();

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
      load();
    });
  }

  function resolve(id: string, refund: boolean) {
    start(async () => {
      await runBlocking(async () => {
        setError(null);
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
          return;
        }
        await load();
      });
    });
  }

  if (loading) {
    return <SkeletonPage variant="adminSplit" />;
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Disputes could not load"
        message="Check your session or connection and try again."
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <AdminPageHeader description="Open, investigate, and resolve customer transaction disputes or issue wallet refunds." />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-5">
        <Card className="p-4 sm:p-5 lg:col-span-5 xl:col-span-4">
          <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/52">
            Open New Dispute
          </p>
          <form
            className="mt-3.5 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              openDispute();
            }}
          >
            <Input
              label="Order reference"
              placeholder="DG-…"
              fieldSize="sm"
              mono
              value={orderRef}
              onChange={(e) => setOrderRef(e.target.value)}
            />
            <Input
              label="Reason"
              fieldSize="sm"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <Button
              type="submit"
              size="sm"
              className="h-10 rounded-xl"
              fullWidth
              disabled={pending}
            >
              Open dispute
            </Button>
          </form>
          {error && (
            <p className="mt-2.5 text-xs font-medium text-danger sm:text-sm" role="alert">
              {error}
            </p>
          )}
        </Card>

        <div className="space-y-2.5 lg:col-span-7 xl:col-span-8">
          <div className="flex items-center justify-between px-0.5">
            <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/52">
              Dispute Queue ({disputes.length})
            </p>
          </div>
          {disputes.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium text-ink/60">No open or historical disputes.</p>
              <p className="mt-1 text-xs text-ink/45">
                Flagged customer transactions will appear here for investigation and wallet refunds.
              </p>
            </Card>
          ) : (
            <ul className="space-y-2.5">
              {disputes.map((d) => (
                <Card as="li" key={d.id} className="p-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono-num text-sm font-semibold text-green">
                          {d.orderRef}
                        </p>
                        <StatusBadge status={d.status} size="xs" />
                      </div>
                      <p className="mt-1 text-[13px] font-medium text-ink sm:text-sm">
                        {d.userPhone} · {formatServiceLabel(d.service)} ·{" "}
                        {formatNaira(d.amount, { compact: true })}
                      </p>
                      <p className="mt-1 break-words text-xs text-ink/68 sm:text-[13px]">
                        {d.reason}
                      </p>
                      <p className="font-mono-num mt-1 text-[11px] text-ink/48">
                        {formatNigeriaDateTime(d.createdAt)}
                      </p>
                    </div>
                    {(d.status === "OPEN" || d.status === "INVESTIGATING") && (
                      <div className="flex flex-wrap gap-2 sm:shrink-0">
                        <Button size="sm" onClick={() => resolve(d.id, true)} disabled={pending}>
                          Resolve + refund
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => resolve(d.id, false)}
                          disabled={pending}
                        >
                          Resolve
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
