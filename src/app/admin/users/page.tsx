"use client";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, CUSTOMERS_TABS } from "@/components/admin/AdminSubTabs";
import { AdminUserDetailModal } from "@/components/admin/AdminUserDetailModal";
import { DesktopOnly, MobileOnly } from "@/components/layout/Responsive";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { SearchField } from "@/components/ui/SearchField";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatNaira } from "@/lib/money";

type User = {
  id: string;
  phone: string;
  name: string | null;
  email: string | null;
  role: string;
  kycTier: string;
  kycStatus: string;
  isActive: boolean;
  lifetimeVolume: number;
  balance: number;
  commissionBalance?: number;
  payrantAccount?: string | null;
  referralCode: string;
};

export default function AdminUsersPage() {
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();

  const load = useCallback((query: string) => {
    setLoadError(false);
    fetch(`/api/admin/users?q=${encodeURIComponent(query)}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setUsers(d.users || []))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const initialQ =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("q")?.trim() || ""
        : "";
    const frame = requestAnimationFrame(() => {
      if (initialQ) setQ(initialQ);
      load(initialQ);
    });
    return () => cancelAnimationFrame(frame);
  }, [load]);

  async function patchAsync(id: string, body: Record<string, unknown>) {
    setError(null);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Update failed");
      return;
    }
    load(q);
  }

  function patch(id: string, body: Record<string, unknown>) {
    start(async () => {
      await patchAsync(id, body);
    });
  }

  if (loading) {
    return <SkeletonPage variant="adminTable" />;
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Users could not load"
        message="Unable to load user directory. Please try again."
        onRetry={() => {
          setLoading(true);
          load(q);
        }}
      />
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <AdminSubTabs tabs={CUSTOMERS_TABS} ariaLabel="Customers and wallets sections" />
      <AdminPageHeader description="Click any user to inspect details, transactions, virtual accounts, and wallet balances." />
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
        <SearchField
          value={q}
          onChange={setQ}
          onSearch={() => load(q)}
          placeholder="Search name, phone, email, or referral code"
          pending={pending}
          className="w-full sm:max-w-lg"
        />
        <p className="font-mono-num shrink-0 text-xs text-ink/52">
          {users.length} account{users.length === 1 ? "" : "s"}
        </p>
      </div>
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      {/* Mobile Compact User Cards */}
      <MobileOnly>
        <ul className="space-y-2.5">
          {users.map((u) => (
            <li
              key={u.id}
              className="app-card overflow-hidden p-3.5 transition active:scale-[0.995]"
            >
              <button
                type="button"
                onClick={() => setSelectedUserId(u.id)}
                className="w-full text-left"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[14px] font-semibold text-ink">
                        {u.name || u.phone}
                      </p>
                      <StatusBadge
                        status={u.isActive ? "ACTIVE" : "SUSPENDED"}
                        size="xs"
                      />
                    </div>
                    <p className="font-mono-num mt-0.5 truncate text-[11px] text-ink/55">
                      {u.phone} · {u.role} · {u.kycTier}
                    </p>
                    {u.payrantAccount ? (
                      <p className="font-mono-num mt-0.5 text-[10.5px] text-green">
                        PalmPay · {u.payrantAccount}
                      </p>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-num text-[14px] font-bold text-ink">
                      {formatNaira(u.balance, { compact: true })}
                    </p>
                    <p className="font-mono-num mt-0.5 text-[11px] text-ink/52">
                      Vol {formatNaira(u.lifetimeVolume, { compact: true })}
                    </p>
                  </div>
                </div>
              </button>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-ink/[0.06] pt-2.5">
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() =>
                      patch(u.id, {
                        role: u.role === "AGENT" ? "USER" : "AGENT",
                      })
                    }
                  >
                    {u.role === "AGENT" ? "Demote" : "Make agent"}
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => patch(u.id, { isActive: !u.isActive })}
                  >
                    {u.isActive ? "Suspend" : "Activate"}
                  </Button>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUserId(u.id)}
                  className="font-mono-num inline-flex min-h-8 items-center px-2 text-xs font-semibold text-green"
                >
                  Details →
                </button>
              </div>
            </li>
          ))}
          {users.length === 0 && (
            <li className="app-card px-4 py-8 text-center text-xs text-ink/55">
              No matching users
            </li>
          )}
        </ul>
      </MobileOnly>

      {/* Desktop Executive Users Table */}
      <DesktopOnly>
        <Card
          role="region"
          aria-label="Users directory table"
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[780px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-ink/[0.03]">
                {[
                  { label: "CUSTOMER", right: false },
                  { label: "ROLE", right: false },
                  { label: "KYC / VA", right: false },
                  { label: "BALANCE", right: true },
                  { label: "VOLUME", right: true },
                  { label: "STATUS", right: false },
                  { label: "ACTIONS", right: true },
                ].map((h) => (
                  <th
                    key={h.label}
                    scope="col"
                    className={`font-mono-num whitespace-nowrap px-3.5 py-2.5 text-[11px] font-semibold tracking-wider text-ink/52 xl:px-4 ${h.right ? "text-right" : ""}`}
                  >
                    {h.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr
                  key={u.id}
                  onClick={() => setSelectedUserId(u.id)}
                  className="cursor-pointer border-b border-line transition last:border-0 hover:bg-[#f8f7f3]"
                >
                  <td className="px-3.5 py-3 xl:px-4">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedUserId(u.id);
                      }}
                      className="text-left"
                    >
                      <p className="font-semibold text-ink hover:text-green">
                        {u.name || u.phone}
                      </p>
                      <p className="font-mono-num text-[11px] text-ink/52">
                        {u.phone}
                        {u.email ? ` · ${u.email}` : ` · ${u.referralCode}`}
                      </p>
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-3 xl:px-4">
                    <span className="inline-flex rounded-md border border-line bg-paper px-2 py-0.5 font-mono-num text-[11px] font-semibold text-ink/75">
                      {u.role}
                    </span>
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-3.5 py-3 text-xs xl:px-4">
                    <p>{u.kycTier}/{u.kycStatus}</p>
                    {u.payrantAccount ? (
                      <p className="text-[11px] text-green">
                        PalmPay · {u.payrantAccount}
                      </p>
                    ) : null}
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-3.5 py-3 text-right font-semibold tabular-nums xl:px-4">
                    {formatNaira(u.balance, { compact: true })}
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-3.5 py-3 text-right text-ink/75 tabular-nums xl:px-4">
                    {formatNaira(u.lifetimeVolume, { compact: true })}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-3 xl:px-4">
                    <StatusBadge
                      status={u.isActive ? "ACTIVE" : "SUSPENDED"}
                      size="xs"
                    />
                  </td>
                  <td
                    className="whitespace-nowrap px-3.5 py-2.5 text-right xl:px-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() => setSelectedUserId(u.id)}
                      >
                        Inspect
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          patch(u.id, {
                            role: u.role === "AGENT" ? "USER" : "AGENT",
                          })
                        }
                      >
                        {u.role === "AGENT" ? "Demote" : "Agent"}
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => patch(u.id, { isActive: !u.isActive })}
                      >
                        {u.isActive ? "Suspend" : "Activate"}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-ink/55"
                  >
                    No matching users
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </DesktopOnly>

      <AdminUserDetailModal
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
        onMutateUser={patchAsync}
        mutating={pending}
      />
    </div>
  );
}
