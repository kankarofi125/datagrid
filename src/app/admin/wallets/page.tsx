"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, CUSTOMERS_TABS } from "@/components/admin/AdminSubTabs";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { formatNaira } from "@/lib/money";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";

type Req = {
  id: string;
  phone?: string;
  amount: number;
  reason: string;
  status: string;
  requestedBy: string;
  approvedBy?: string | null;
  createdAt: string;
};

export default function AdminWalletsPage() {
  const { runBlocking } = useBlockingLoader();
  const [requests, setRequests] = useState<Req[]>([]);
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("1000");
  const [reason, setReason] = useState("Support goodwill");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();
  const isDev = process.env.NODE_ENV === "development";

  function load() {
    setLoadError(false);
    return fetch("/api/admin/wallets")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setRequests(d.requests || []))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => void load());
    return () => cancelAnimationFrame(frame);
  }, []);

  function create() {
    start(async () => {
      setError(null);
      setMsg(null);
      const res = await fetch("/api/admin/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, amount: Number(amount), reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed");
        return;
      }
      setMsg(`Request ${data.request.id.slice(0, 8)}… pending second approval`);
      load();
    });
  }

  function decide(id: string, decision: "APPROVE" | "REJECT", force?: boolean) {
    start(async () => {
      await runBlocking(async () => {
        setError(null);
        setMsg(null);
        const res = await fetch("/api/admin/wallets", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, decision, force }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Failed");
          return;
        }
        setMsg(`${decision} · ${data.orderRef || data.status}`);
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
        title="Wallet credit requests unavailable"
        message="Unable to load manual credit requests. Please retry."
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={CUSTOMERS_TABS} ariaLabel="Customers and wallets sections" />
      <AdminPageHeader
        description="Manual wallet credits require dual approval: one admin requests, another approves."
      />

      <Card className="max-w-md p-5">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            create();
          }}
        >
          <PhoneInput label="User phone" value={phone} onChange={setPhone} />
          <Input
            label="Amount"
            mono
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <Input
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" fullWidth disabled={pending}>
            Create credit request
          </Button>
          {msg && <p className="text-sm text-green">{msg}</p>}
          {error && <p className="text-sm text-danger">{error}</p>}
        </form>
      </Card>

      <ul className="space-y-2">
        {requests.map((r) => (
          <Card
            as="li"
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-3 p-4"
          >
            <div>
              <div className="flex items-center gap-2">
                <p className="font-mono-num font-semibold text-green tabular-nums">
                  {formatNaira(r.amount)}
                </p>
                <StatusBadge status={r.status} size="xs" />
              </div>
              <p className="mt-1 text-sm">
                {r.phone} · {r.reason}
              </p>
              <p className="font-mono-num mt-0.5 text-[10px] text-ink/45">
                {formatNigeriaDateTime(r.createdAt)}
              </p>
            </div>
            {r.status === "PENDING" && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => decide(r.id, "APPROVE")} disabled={pending}>
                  Approve
                </Button>
                {isDev && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => decide(r.id, "APPROVE", true)}
                    disabled={pending}
                  >
                    Force (dev)
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => decide(r.id, "REJECT")}
                  disabled={pending}
                >
                  Reject
                </Button>
              </div>
            )}
          </Card>
        ))}
      </ul>
    </div>
  );
}
