"use client";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, CUSTOMERS_TABS } from "@/components/admin/AdminSubTabs";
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
  role: string;
  kycTier: string;
  kycStatus: string;
  isActive: boolean;
  lifetimeVolume: number;
  balance: number;
  referralCode: string;
};

export default function AdminUsersPage() {
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<User[]>([]);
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

  function patch(id: string, body: Record<string, unknown>) {
    start(async () => {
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
    <div className="space-y-5">
      <AdminSubTabs tabs={CUSTOMERS_TABS} ariaLabel="Customers and wallets sections" />
      <AdminPageHeader description="Search accounts, review KYC tiers, and manage roles or suspensions." />
      <SearchField
        value={q}
        onChange={setQ}
        onSearch={() => load(q)}
        placeholder="Search phone or referral code"
        pending={pending}
        className="max-w-xl"
      />
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <Card
        role="region"
        aria-label="Users directory table"
        tabIndex={0}
        className="overflow-x-auto"
      >
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-ink/[0.03]">
              {["PHONE", "ROLE", "KYC", "BALANCE", "VOLUME", "STATUS", "ACTIONS"].map(
                (h) => (
                  <th
                    key={h}
                    scope="col"
                    className="font-mono-num px-3 py-2.5 text-[10px] tracking-wider text-ink/50"
                  >
                    {h}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-line last:border-0 hover:bg-ink/[0.015]">
                <td className="px-3 py-2.5">
                  <p className="font-mono-num font-medium">{u.phone}</p>
                  <p className="text-xs text-ink/45">{u.referralCode}</p>
                </td>
                <td className="px-3 py-2.5">
                  <span className="inline-flex rounded-md border border-line bg-paper px-2 py-0.5 font-mono-num text-[10px] font-semibold text-ink/75">
                    {u.role}
                  </span>
                </td>
                <td className="font-mono-num px-3 py-2.5 text-xs">
                  {u.kycTier}/{u.kycStatus}
                </td>
                <td className="font-mono-num px-3 py-2.5 tabular-nums">
                  {formatNaira(u.balance, { compact: true })}
                </td>
                <td className="font-mono-num px-3 py-2.5 tabular-nums">
                  {formatNaira(u.lifetimeVolume, { compact: true })}
                </td>
                <td className="px-3 py-2.5">
                  <StatusBadge
                    status={u.isActive ? "ACTIVE" : "SUSPENDED"}
                    size="xs"
                  />
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    <Button
                      size="sm"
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
                      size="sm"
                      variant="ghost"
                      onClick={() => patch(u.id, { isActive: !u.isActive })}
                    >
                      {u.isActive ? "Suspend" : "Activate"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        patch(u.id, { kycStatus: "APPROVED", kycTier: "T1" })
                      }
                    >
                      KYC T1
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
