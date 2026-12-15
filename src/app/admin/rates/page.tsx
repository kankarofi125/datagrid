"use client";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, PLANS_TABS } from "@/components/admin/AdminSubTabs";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { formatNaira } from "@/lib/money";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";

type Plan = {
  id: string;
  name: string;
  type: string;
  networkCode: string;
  retailPrice: number;
  resellerPrice: number;
  isActive: boolean;
};

export default function AdminRatesPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();

  const load = useCallback(() => {
    setLoadError(false);
    fetch("/api/admin/plans")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setPlans(d.plans || []))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => load());
    return () => cancelAnimationFrame(frame);
  }, [load]);

  function update(id: string, patch: Partial<Plan>) {
    start(async () => {
      setMsg(null);
      setError(null);
      const res = await fetch("/api/admin/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Update failed");
        return;
      }
      setMsg("Saved");
      load();
    });
  }

  if (loading) {
    return <SkeletonPage variant="adminTable" />;
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Plans could not load"
        message="Unable to load rate catalog. Please retry."
        onRetry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={PLANS_TABS} ariaLabel="Plans and catalog sections" />
      <AdminPageHeader description="Bulk-friendly plan editor for retail & reseller margin control." />
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      {msg && <p className="text-sm text-green" role="status">{msg}</p>}

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-ink/[0.03]">
              {["NETWORK", "PLAN", "TYPE", "RETAIL", "RESELLER", "ACTIVE", ""].map((h) => (
                <th
                  key={h}
                  className="font-mono-num px-3 py-2 text-[10px] tracking-wider text-ink/45"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {plans.map((p) => (
              <tr key={p.id} className="border-b border-line last:border-0">
                <td className="px-3 py-2 font-semibold">
                  <form
                    id={`plan-${p.id}`}
                    onSubmit={(event) => {
                      event.preventDefault();
                      const data = new FormData(event.currentTarget);
                      update(p.id, {
                        retailPrice: Number(data.get("retail")),
                        resellerPrice: Number(data.get("reseller")),
                      });
                    }}
                  />
                  {p.networkCode}
                </td>
                <td className="px-3 py-2">{p.name}</td>
                <td className="font-mono-num px-3 py-2 text-xs">{p.type}</td>
                <td className="px-3 py-2">
                  <Input
                    type="number"
                    name="retail"
                    form={`plan-${p.id}`}
                    className="h-9 w-24 rounded-lg px-2 text-sm"
                    defaultValue={p.retailPrice}
                    mono
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    type="number"
                    name="reseller"
                    form={`plan-${p.id}`}
                    className="h-9 w-24 rounded-lg px-2 text-sm"
                    defaultValue={p.resellerPrice}
                    mono
                  />
                </td>
                <td className="px-3 py-2">
                  <Button
                    size="sm"
                    variant={p.isActive ? "secondary" : "ghost"}
                    className="h-7 px-2 font-mono-num text-[10px]"
                    onClick={() => update(p.id, { isActive: !p.isActive })}
                  >
                    {p.isActive ? "ON" : "OFF"}
                  </Button>
                </td>
                <td className="px-3 py-2">
                  <Button
                    type="submit"
                    form={`plan-${p.id}`}
                    size="sm"
                    disabled={pending}
                  >
                    Save
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="font-mono-num text-xs text-ink/40">
        Live catalog: current retail example {plans[0] ? formatNaira(plans[0].retailPrice) : "—"}
      </p>
    </div>
  );
}
