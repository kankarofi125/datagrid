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
    const initialPhone =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("phone")?.trim() || ""
        : "";
    const frame = requestAnimationFrame(() => {
      if (initialPhone) setPhone(initialPhone);
      void load();
    });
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
    return <SkeletonPage variant="adminSplit" />;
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
    <div className="space-y-4 lg:space-y-5">
      <AdminSubTabs tabs={CUSTOMERS_TABS} ariaLabel="Customers and wallets sections" />
      <AdminPageHeader
        description="Manual wallet credits require dual approval: one admin requests, another approves."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-5">
        <Card className="p-4 sm:p-5 lg:col-span-5 xl:col-span-4">
          <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/52">
            New Credit Request
          </p>
          <form
            className="mt-3.5 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              create();
            }}
          >
            <PhoneInput label="User phone" value={phone} onChange={setPhone} />
            <Input
              label="Amount (₦)"
              inputMode="numeric"
              fieldSize="sm"
              mono
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <Input
              label="Reason"
              fieldSize="sm"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <Button type="submit" size="sm" className="h-10 rounded-xl" fullWidth disabled={pending}>
              Create credit request
            </Button>
            {msg && <p className="text-xs font-medium text-green sm:text-sm">{msg}</p>}
            {error && <p className="text-xs font-medium text-danger sm:text-sm">{error}</p>}
          </form>
        </Card>

        <div className="space-y-2.5 lg:col-span-7 xl:col-span-8">
          <div className="flex items-center justify-between px-0.5">
            <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/52">
              Approval Queue ({requests.length})
            </p>
          </div>
          {requests.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium text-ink/60">No manual wallet credit requests yet.</p>
              <p className="mt-1 text-xs text-ink/45">
                Requests submitted on the left appear here for dual-control approval.
              </p>
            </Card>
          ) : (
            <ul className="space-y-2.5">
              {requests.map((r) => (
                <Card
                  as="li"
                  key={r.id}
                  className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono-num text-base font-bold text-green tabular-nums">
                        {formatNaira(r.amount)}
                      </p>
                      <StatusBadge status={r.status} size="xs" />
                    </div>
                    <p className="mt-1 break-words text-[13px] font-medium text-ink sm:text-sm">
                      {r.phone} · {r.reason}
                    </p>
                    <p className="font-mono-num mt-0.5 text-[11px] text-ink/50">
                      {formatNigeriaDateTime(r.createdAt)}
                    </p>
                  </div>
                  {r.status === "PENDING" && (
                    <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:shrink-0">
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
          )}
        </div>
      </div>
    </div>
  );
}
