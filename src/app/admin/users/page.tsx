"use client";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminUserDetailModal } from "@/components/admin/AdminUserDetailModal";
import { activeCopy, roleCopy } from "@/components/admin/confirm-copy";
import { formatCount } from "@/components/admin/format";
import { ConfirmDialog, type ConfirmRequest, FilterBar, LoadError, Notice, PageSkeleton, SearchForm, TABLE_SCROLL } from "@/components/admin/tables";
import { EmptyState, ROWS_IN } from "@/components/admin/ui";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { useEntrance } from "@/components/buy/useEntrance";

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

const ROLE_LABELS: Record<string, string> = {
  USER: "Customer",
  AGENT: "Agent",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super admin",
};

function initials(name: string | null, phone: string): string {
  const letters = (name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
  return letters || phone.slice(-2);
}

function Avatar({ name, phone }: { name: string | null; phone: string }) {
  return (
    <span
      aria-hidden
      className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-well text-xs font-bold text-ink"
    >
      {initials(name, phone)}
    </span>
  );
}

export default function AdminUsersPage() {
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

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

  const rowsKey = loading ? "" : `${users.length}:${users[0]?.id ?? ""}`;
  const rowsIn = useEntrance(rowsKey) ? ROWS_IN : undefined;

  if (loading) {
    return <PageSkeleton />;
  }

  const roleButton = (u: User) => (
    <Button
      size="sm"
      variant="soft"
      className="max-lg:h-11 xl:h-8"
      onClick={() =>
        setConfirm({
          ...roleCopy(u),
          onConfirm: () => patch(u.id, { role: u.role === "AGENT" ? "USER" : "AGENT" }),
        })
      }
    >
      {u.role === "AGENT" ? "Demote" : "Make agent"}
    </Button>
  );

  const activeButton = (u: User) => (
    <Button
      size="sm"
      variant={u.isActive ? "danger" : "secondary"}
      className="max-lg:h-11 xl:h-8"
      onClick={() =>
        setConfirm({
          ...activeCopy(u),
          onConfirm: () => patch(u.id, { isActive: !u.isActive }),
        })
      }
    >
      {u.isActive ? "Suspend" : "Activate"}
    </Button>
  );

  return (
    <div className="rise-group space-y-gutter">
      <AdminPageHeader title="Customers" />
      <FilterBar>
        <SearchForm
          value={q}
          onChange={setQ}
          onSearch={() => load(q)}
          label="Search customers"
          placeholder="Name, phone or email"
          pending={pending}
          className="lg:max-w-lg"
        />
      </FilterBar>
      <Notice tone="danger">{error}</Notice>

      {loadError ? (
        <LoadError
          title="Users could not load"
          message="Check your connection and try again."
          onRetry={() => {
            setLoading(true);
            load(q);
          }}
        />
      ) : users.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon="users"
            title="No matching customers"
            message="Check the spelling, or search by phone number."
            action={
              <Button
                variant="ghost"
                onClick={() => {
                  setQ("");
                  load("");
                }}
              >
                Clear search
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <ul key={rowsKey} className={cn("animate-none! space-y-gutter xl:hidden", rowsIn)}>
            {users.map((u) => (
              <li key={u.id} className="surface overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSelectedUserId(u.id)}
                  className="flex w-full items-start gap-3 p-3.5 text-left hover:bg-well"
                >
                  <Avatar name={u.name} phone={u.phone} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {u.name || u.phone}
                    </span>
                    <span className="num block truncate text-xs text-ink/65">{u.phone}</span>
                    <span className="block truncate text-xs text-ink/65">
                      {ROLE_LABELS[u.role] || u.role} · KYC {u.kycTier}
                    </span>
                    {u.payrantAccount ? (
                      <span className="num block truncate text-xs text-ink/65">
                        PalmPay {u.payrantAccount}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="num text-sm font-semibold text-ink">{formatNaira(u.balance)}</span>
                    <StatusBadge status={u.isActive ? "ACTIVE" : "SUSPENDED"} size="xs" />
                  </span>
                  <Icon name="chevron-right" size={16} className="mt-0.5 shrink-0 text-ink/65" />
                </button>
                <div className="flex flex-wrap items-center gap-2 border-t border-line px-3.5 py-2.5">
                  <p className="min-w-0 flex-1 text-xs text-ink/65">
                    Volume <span className="num font-medium text-ink">{formatNaira(u.lifetimeVolume, { compact: true })}</span>
                  </p>
                  {roleButton(u)}
                  {activeButton(u)}
                </div>
              </li>
            ))}
          </ul>

          <div
            role="region"
            aria-label="Customers"
            tabIndex={0}
            className={cn("surface animate-none! hidden xl:block", TABLE_SCROLL)}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Customer</th>
                  <th scope="col">Role</th>
                  <th scope="col">KYC and account</th>
                  <th scope="col" className="amount">Balance</th>
                  <th scope="col" className="amount">Volume</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="amount">Actions</th>
                </tr>
              </thead>
              <tbody key={rowsKey} className={rowsIn}>
                {users.map((u) => (
                  <tr key={u.id} onClick={() => setSelectedUserId(u.id)} className="cursor-pointer">
                    <td>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedUserId(u.id);
                        }}
                        className="group flex items-center gap-2.5 text-left"
                      >
                        <Avatar name={u.name} phone={u.phone} />
                        <span className="min-w-0">
                          <span className="block max-w-[220px] truncate font-semibold text-ink group-hover:text-brand">
                            {u.name || u.phone}
                          </span>
                          <span className="num block max-w-[220px] truncate text-xs text-ink/65">
                            {u.phone}
                            {u.email ? ` · ${u.email}` : ` · ${u.referralCode}`}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="whitespace-nowrap">{ROLE_LABELS[u.role] || u.role}</td>
                    <td className="whitespace-nowrap">
                      <span className="block">
                        {u.kycTier} · {u.kycStatus.charAt(0) + u.kycStatus.slice(1).toLowerCase()}
                      </span>
                      {u.payrantAccount ? (
                        <span className="num block text-xs text-ink/65">PalmPay {u.payrantAccount}</span>
                      ) : null}
                    </td>
                    <td className="amount num font-semibold">{formatNaira(u.balance)}</td>
                    <td className="amount num text-ink/72">{formatNaira(u.lifetimeVolume, { compact: true })}</td>
                    <td><StatusBadge status={u.isActive ? "ACTIVE" : "SUSPENDED"} size="xs" /></td>
                    <td className="amount" onClick={(e) => e.stopPropagation()}>
                      <span className="inline-flex gap-1.5">
                        {roleButton(u)}
                        {activeButton(u)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="px-1 text-xs text-ink/65">
            {formatCount(users.length)} {users.length === 1 ? "account" : "accounts"}
            {users.length >= 50 ? " shown. Search to find others." : ""}
          </p>
        </>
      )}

      {/* Boxless wrapper: the page entrance must not override the dialog's own motion. */}
      <div className="contents">
        <AdminUserDetailModal
          userId={selectedUserId}
          onClose={() => {
            setSelectedUserId(null);
            setError(null);
          }}
          onMutateUser={patchAsync}
          mutating={pending}
          actionError={error}
        />
      </div>

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
