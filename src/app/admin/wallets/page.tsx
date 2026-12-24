"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { ConfirmDialog, type ConfirmRequest, LoadError, Notice, PageSkeleton } from "@/components/admin/tables";
import { AdminPanel, EmptyState } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";

type Req = {
  id: string;
  phone?: string;
  name?: string | null;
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
  /** Where the latest message belongs: the request form or the approval queue. */
  const [messageAt, setMessageAt] = useState<"form" | "queue">("form");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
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
      setMessageAt("form");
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
        setMessageAt("queue");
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
        setMsg(`${decision === "APPROVE" ? "Approved" : "Rejected"} · ${data.orderRef || data.status}`);
        await load();
      });
    });
  }

  if (loading) {
    return <PageSkeleton rows={4} />;
  }

  if (loadError) {
    return (
      <LoadError
        title="Wallet credit requests unavailable"
        message="Check your connection and try again."
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }

  const customer = (r: Req) => (r.name ? `${r.name} (${r.phone})` : r.phone || "this customer");

  function askApprove(r: Req, force?: boolean) {
    setConfirm({
      title: force ? "Force approve this credit?" : "Approve wallet credit?",
      message: `${formatNaira(r.amount)} is added to the wallet of ${customer(r)}. Reason: ${r.reason}.${
        force ? " This skips the second-admin rule (development only)." : ""
      }`,
      confirmLabel: `Approve ${formatNaira(r.amount)}`,
      onConfirm: () => decide(r.id, "APPROVE", force),
    });
  }

  function askReject(r: Req) {
    setConfirm({
      title: "Reject wallet credit?",
      message: `The request for ${formatNaira(r.amount)} to ${customer(r)} is closed. No money moves.`,
      confirmLabel: "Reject request",
      tone: "danger",
      onConfirm: () => decide(r.id, "REJECT"),
    });
  }

  const waiting = requests.filter((r) => r.status === "PENDING").length;
  const messages = (
    <>
      <Notice tone="success">{error ? null : msg}</Notice>
      <Notice tone="danger">{error}</Notice>
    </>
  );

  return (
    <div className="rise-group space-y-4">
      <AdminPageHeader description="Manual credits take two admins: one requests, a different one approves." />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        <AdminPanel title="New credit request" className="lg:col-span-5 xl:col-span-4">
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              create();
            }}
          >
            <PhoneInput label="Customer phone" value={phone} onChange={setPhone} />
            <Input
              label="Amount (₦)"
              inputMode="numeric"
              mono
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Button type="submit" fullWidth disabled={pending}>
              Send for approval
            </Button>
            <p className="text-xs text-ink/60">No money moves until a second admin approves.</p>
            {messageAt === "form" ? messages : null}
          </form>
        </AdminPanel>

        <section className="min-w-0 space-y-3 lg:col-span-7 xl:col-span-8" aria-labelledby="queue-title">
          <div className="flex items-center justify-between gap-2">
            <h2 id="queue-title" className="text-[15px] font-semibold text-ink">
              Approval queue
            </h2>
            <span className="text-xs text-ink/60">
              {waiting} waiting · {requests.length} total
            </span>
          </div>
          {messageAt === "queue" ? messages : null}
          {requests.length === 0 ? (
            <div className="surface">
              <EmptyState
                icon="wallet"
                title="No credit requests yet"
                message="Requests you send appear here for a second admin to approve."
              />
            </div>
          ) : (
            <ul className="space-y-3">
              {requests.map((r) => (
                <li
                  key={r.id}
                  className={cn("surface overflow-hidden", r.status === "PENDING" && "border-warning!")}
                >
                  <div className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="num text-2xl font-bold tracking-[-0.03em] text-ink">
                        {formatNaira(r.amount)}
                      </p>
                      <StatusBadge
                        status={r.status}
                        label={r.status === "PENDING" ? "Needs second approval" : undefined}
                      />
                    </div>
                    <p className="mt-1 break-words text-[13px] text-ink">
                      {r.name ? <span className="font-semibold">{r.name} · </span> : null}
                      <span className="num">{r.phone}</span>
                    </p>
                    <p className="break-words text-[13px] text-ink/72">{r.reason}</p>

                    <ol className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
                      <Step
                        done
                        title="1. Requested"
                        detail={formatNigeriaDateTime(r.createdAt)}
                      />
                      {r.status === "PENDING" ? (
                        <Step title="2. Second admin" detail="Waiting. Must be someone else." />
                      ) : r.status === "REJECTED" ? (
                        <Step failed title="2. Rejected" detail="No money was moved." />
                      ) : (
                        <Step done title="2. Approved" detail="The wallet was credited." />
                      )}
                    </ol>
                  </div>
                  {r.status === "PENDING" && (
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-well px-4 py-3">
                      {isDev && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="mr-auto max-lg:h-11"
                          onClick={() => askApprove(r, true)}
                          disabled={pending}
                        >
                          Force (dev)
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="danger"
                        className="max-lg:h-11"
                        onClick={() => askReject(r)}
                        disabled={pending}
                      >
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        className="max-lg:h-11"
                        onClick={() => askApprove(r)}
                        disabled={pending}
                      >
                        Approve credit
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

function Step({
  title,
  detail,
  done,
  failed,
}: {
  title: string;
  detail: string;
  done?: boolean;
  failed?: boolean;
}) {
  return (
    <li className="flex items-start gap-2">
      <span
        aria-hidden
        className={cn(
          "grid h-6 w-6 shrink-0 place-items-center rounded-full",
          done ? "bg-success-soft text-success" : failed ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning"
        )}
      >
        <Icon name={done ? "check" : failed ? "x" : "clock"} size={14} />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-ink">{title}</span>
        <span className="block text-xs text-ink/60">{detail}</span>
      </span>
    </li>
  );
}
