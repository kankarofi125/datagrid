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
    return <SkeletonPage variant="adminTable" />;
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
    <div className="space-y-5">
      <AdminPageHeader description="Open, investigate, and resolve customer transaction disputes or issue wallet refunds." />

      <Card className="max-w-2xl p-4">
        <form
          className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            openDispute();
          }}
        >
          <Input
            label="Order reference"
            placeholder="DG-…"
            mono
            value={orderRef}
            onChange={(e) => setOrderRef(e.target.value)}
          />
          <Input
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" disabled={pending}>
            Open
          </Button>
        </form>
        {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
      </Card>

      <ul className="space-y-2">
        {disputes.map((d) => (
          <Card as="li" key={d.id} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono-num font-semibold text-green">{d.orderRef}</p>
                  <StatusBadge status={d.status} size="xs" />
                </div>
                <p className="mt-1 text-sm">
                  {d.userPhone} · {formatServiceLabel(d.service)} ·{" "}
                  {formatNaira(d.amount, { compact: true })}
                </p>
                <p className="mt-1 text-sm text-ink/65">{d.reason}</p>
                <p className="font-mono-num mt-0.5 text-[10px] text-ink/45">
                  {formatNigeriaDateTime(d.createdAt)}
                </p>
              </div>
              {(d.status === "OPEN" || d.status === "INVESTIGATING") && (
                <div className="flex gap-2">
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
        {disputes.length === 0 && (
          <p className="text-sm text-ink/50">No disputes</p>
        )}
      </ul>
    </div>
  );
}
