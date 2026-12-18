"use client";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, PLANS_TABS } from "@/components/admin/AdminSubTabs";
import { DesktopOnly, MobileOnly } from "@/components/layout/Responsive";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Plan = {
  id: string;
  name: string;
  type: string;
  networkCode: string;
  retailPrice: number;
  resellerPrice: number;
  isActive: boolean;
};

type IdentityRate = {
  code: string;
  name: string;
  shortName: string;
  category: string;
  retailPrice: number;
  resellerPrice: number;
  isActive: boolean;
};

export default function AdminRatesPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [identityRates, setIdentityRates] = useState<IdentityRate[]>([]);
  const [identityMode, setIdentityMode] = useState<string>("UNCONFIGURED");
  const [rateTab, setRateTab] = useState<"data" | "identity">("data");
  const [networkFilter, setNetworkFilter] = useState<string>("ALL");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();

  const load = useCallback(() => {
    setLoadError(false);
    Promise.all([
      fetch("/api/admin/plans").then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
      fetch("/api/admin/identity")
        .then((r) => (r.ok ? r.json() : { services: [], mode: "UNCONFIGURED" }))
        .catch(() => ({ services: [], mode: "UNCONFIGURED" })),
    ])
      .then(([planData, idData]) => {
        setPlans(planData.plans || []);
        setIdentityRates(idData.services || []);
        if (idData.mode) setIdentityMode(idData.mode);
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => load());
    return () => cancelAnimationFrame(frame);
  }, [load]);

  const networks = useMemo(() => {
    const set = new Set<string>();
    for (const p of plans) set.add(p.networkCode);
    return ["ALL", ...Array.from(set)];
  }, [plans]);

  const visiblePlans = useMemo(
    () =>
      networkFilter === "ALL"
        ? plans
        : plans.filter((p) => p.networkCode === networkFilter),
    [plans, networkFilter]
  );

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

  function updateIdentity(
    code: string,
    patch: Partial<Pick<IdentityRate, "retailPrice" | "resellerPrice" | "isActive">>
  ) {
    start(async () => {
      setMsg(null);
      setError(null);
      const res = await fetch("/api/admin/identity", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, ...patch }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Identity rate update failed");
        return;
      }
      setMsg("Identity rate saved");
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
    <div className="space-y-4 lg:space-y-5">
      <AdminSubTabs tabs={PLANS_TABS} ariaLabel="Plans and catalog sections" />
      <AdminPageHeader
        description="Bulk-friendly rate editor for Data plans and Prembly Identity verification channels."
        actions={
          <div
            role="tablist"
            aria-label="Rate category"
            className="inline-flex rounded-xl border border-line bg-white p-0.5 shadow-2xs"
          >
            {(
              [
                ["data", `Data Plans (${plans.length})`],
                ["identity", `Identity Checks (${identityRates.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={rateTab === key}
                onClick={() => {
                  setRateTab(key);
                  setMsg(null);
                  setError(null);
                }}
                className={cn(
                  "font-mono-num min-h-9 rounded-[10px] px-3 py-1.5 text-xs font-semibold transition",
                  rateTab === key
                    ? "bg-[#062419] text-white"
                    : "text-ink/58 hover:text-ink"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      {msg && <p className="text-sm text-green" role="status">{msg}</p>}

      {rateTab === "identity" ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink/60">
              Prembly Identitypass verification pricing · Mode:{" "}
              <strong className="font-mono-num text-ink">{identityMode}</strong>
            </p>
            <p className="font-mono-num text-xs text-ink/50">
              Upstream cost auto-recorded per call
            </p>
          </div>

          <MobileOnly>
            <ul className="space-y-2.5">
              {identityRates.map((svc) => (
                <Card as="li" key={svc.code} className="p-3.5">
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      const fd = new FormData(event.currentTarget);
                      updateIdentity(svc.code, {
                        retailPrice: Number(fd.get("retail")),
                        resellerPrice: Number(fd.get("reseller")),
                      });
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-ink">
                          {svc.name}
                        </p>
                        <p className="font-mono-num mt-0.5 text-[11px] text-ink/52">
                          {svc.code} · {svc.category}
                        </p>
                      </div>
                      <StatusBadge status={svc.isActive ? "ACTIVE" : "OFF"} size="xs" />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      <Input
                        label="Retail (₦)"
                        type="number"
                        inputMode="numeric"
                        name="retail"
                        fieldSize="sm"
                        defaultValue={svc.retailPrice}
                        mono
                      />
                      <Input
                        label="Reseller (₦)"
                        type="number"
                        inputMode="numeric"
                        name="reseller"
                        fieldSize="sm"
                        defaultValue={svc.resellerPrice}
                        mono
                      />
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        size="xs"
                        variant={svc.isActive ? "secondary" : "ghost"}
                        onClick={() => updateIdentity(svc.code, { isActive: !svc.isActive })}
                      >
                        {svc.isActive ? "Active · Turn OFF" : "Off · Turn ON"}
                      </Button>
                      <Button type="submit" size="xs" disabled={pending}>
                        Save
                      </Button>
                    </div>
                  </form>
                </Card>
              ))}
            </ul>
          </MobileOnly>

          <DesktopOnly>
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-line bg-paper text-left font-mono-num text-[11px] uppercase tracking-wider text-ink/55">
                  <tr>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Retail (₦)</th>
                    <th className="px-4 py-3">Reseller (₦)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {identityRates.map((svc) => (
                    <tr key={svc.code} className="hover:bg-paper/60">
                      <td className="px-4 py-2.5">
                        <form
                          id={`idv-${svc.code}`}
                          onSubmit={(event) => {
                            event.preventDefault();
                            const fd = new FormData(event.currentTarget);
                            updateIdentity(svc.code, {
                              retailPrice: Number(fd.get("retail")),
                              resellerPrice: Number(fd.get("reseller")),
                            });
                          }}
                        />
                        <p className="font-semibold text-ink">{svc.name}</p>
                        <p className="font-mono-num text-[11px] text-ink/50">{svc.code}</p>
                      </td>
                      <td className="font-mono-num whitespace-nowrap px-4 py-2.5 text-xs text-ink/65">
                        {svc.category}
                      </td>
                      <td className="px-4 py-2">
                        <Input
                          type="number"
                          inputMode="numeric"
                          name="retail"
                          form={`idv-${svc.code}`}
                          fieldSize="xs"
                          wrapperClassName="w-28 lg:w-32"
                          defaultValue={svc.retailPrice}
                          mono
                        />
                      </td>
                      <td className="px-4 py-2">
                        <Input
                          type="number"
                          inputMode="numeric"
                          name="reseller"
                          form={`idv-${svc.code}`}
                          fieldSize="xs"
                          wrapperClassName="w-28 lg:w-32"
                          defaultValue={svc.resellerPrice}
                          mono
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-2">
                        <Button
                          size="xs"
                          variant={svc.isActive ? "secondary" : "ghost"}
                          onClick={() => updateIdentity(svc.code, { isActive: !svc.isActive })}
                        >
                          {svc.isActive ? "ON" : "OFF"}
                        </Button>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-right">
                        <Button
                          type="submit"
                          form={`idv-${svc.code}`}
                          size="xs"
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
          </DesktopOnly>
        </section>
      ) : (
        <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="no-scrollbar flex max-w-full flex-nowrap gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
          {networks.map((net) => (
            <button
              key={net}
              type="button"
              aria-pressed={networkFilter === net}
              onClick={() => setNetworkFilter(net)}
              className={cn(
                "font-mono-num min-h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold transition lg:min-h-9 lg:text-xs",
                networkFilter === net
                  ? "border-green/30 bg-green-deep text-paper"
                  : "border-line bg-white text-ink/65 hover:border-ink/25 hover:text-ink"
              )}
            >
              {net}
            </button>
          ))}
        </div>
        <p className="font-mono-num text-xs text-ink/52">
          {visiblePlans.length} plan{visiblePlans.length === 1 ? "" : "s"}
        </p>
      </div>

      {/* Mobile & Tablet Stacked Rate Editor Cards (zero horizontal scrolling) */}
      <MobileOnly>
        <ul className="space-y-2.5">
          {visiblePlans.map((p) => (
            <Card as="li" key={p.id} className="p-3.5">
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  update(p.id, {
                    retailPrice: Number(data.get("retail")),
                    resellerPrice: Number(data.get("reseller")),
                  });
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-ink">
                      {p.networkCode} · {p.name}
                    </p>
                    <p className="font-mono-num mt-0.5 text-[11px] text-ink/52">
                      {p.type}
                    </p>
                  </div>
                  <StatusBadge status={p.isActive ? "ACTIVE" : "OFF"} size="xs" />
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <Input
                    label="Retail (₦)"
                    type="number"
                    inputMode="numeric"
                    name="retail"
                    fieldSize="xs"
                    defaultValue={p.retailPrice}
                    mono
                  />
                  <Input
                    label="Reseller (₦)"
                    type="number"
                    inputMode="numeric"
                    name="reseller"
                    fieldSize="xs"
                    defaultValue={p.resellerPrice}
                    mono
                  />
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                  <Button
                    size="xs"
                    variant={p.isActive ? "secondary" : "ghost"}
                    onClick={() => update(p.id, { isActive: !p.isActive })}
                    disabled={pending}
                  >
                    {p.isActive ? "Active · Turn off" : "Off · Turn on"}
                  </Button>
                  <Button type="submit" size="xs" disabled={pending}>
                    Save prices
                  </Button>
                </div>
              </form>
            </Card>
          ))}
          {visiblePlans.length === 0 && (
            <Card as="li" className="p-8 text-center text-xs text-ink/55">
              No plans in this filter
            </Card>
          )}
        </ul>
      </MobileOnly>

      {/* Desktop Bulk Rate Table */}
      <DesktopOnly>
        <Card
          role="region"
          aria-label="Data plan rate catalog"
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[740px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-ink/[0.03]">
                {["NETWORK", "PLAN", "TYPE", "RETAIL (₦)", "RESELLER (₦)", "STATUS", ""].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="font-mono-num whitespace-nowrap px-4 py-2.5 text-[11px] font-semibold tracking-wider text-ink/52"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visiblePlans.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-0 hover:bg-ink/[0.02]">
                  <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-ink">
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
                  <td className="px-4 py-2.5 font-medium text-ink">{p.name}</td>
                  <td className="font-mono-num whitespace-nowrap px-4 py-2.5 text-xs text-ink/65">
                    {p.type}
                  </td>
                  <td className="px-4 py-2">
                    <Input
                      type="number"
                      inputMode="numeric"
                      name="retail"
                      form={`plan-${p.id}`}
                      fieldSize="xs"
                      wrapperClassName="w-28 lg:w-32"
                      defaultValue={p.retailPrice}
                      mono
                    />
                  </td>
                  <td className="px-4 py-2">
                    <Input
                      type="number"
                      inputMode="numeric"
                      name="reseller"
                      form={`plan-${p.id}`}
                      fieldSize="xs"
                      wrapperClassName="w-28 lg:w-32"
                      defaultValue={p.resellerPrice}
                      mono
                    />
                  </td>
                  <td className="whitespace-nowrap px-4 py-2">
                    <Button
                      size="xs"
                      variant={p.isActive ? "secondary" : "ghost"}
                      onClick={() => update(p.id, { isActive: !p.isActive })}
                    >
                      {p.isActive ? "ON" : "OFF"}
                    </Button>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <Button
                      type="submit"
                      form={`plan-${p.id}`}
                      size="xs"
                      disabled={pending}
                    >
                      Save
                    </Button>
                  </td>
                </tr>
              ))}
              {visiblePlans.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-ink/55">
                    No plans in this filter
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </DesktopOnly>

      <p className="font-mono-num text-xs text-ink/48">
        Live catalog: current retail example {plans[0] ? formatNaira(plans[0].retailPrice) : "—"}
      </p>
        </>
      )}
    </div>
  );
}
