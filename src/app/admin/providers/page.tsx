"use client";

import { formatNigeriaDateTime } from "@/lib/time";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, INFRA_TABS } from "@/components/admin/AdminSubTabs";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { Reveal } from "@/components/motion/Reveal";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatNaira } from "@/lib/money";

type Provider = {
  id: string;
  code: string;
  name: string;
  role: string;
  priority: number;
  isActive: boolean;
  successRate: number;
  lastHealth: string | null;
};

type Log = {
  id: string;
  provider: string;
  action: string;
  success: boolean;
  latencyMs: number | null;
  error: string | null;
  createdAt: string;
};

type WholesalerStatus = "HEALTHY" | "DEGRADED" | "IDLE" | "DISABLED";

type DataWholesaler = {
  providerId: string;
  label: string;
  enabled: boolean;
  planCount: number;
  fetchedAt: number | null;
  balanceNgn: number | null;
  lastError: string | null;
  coolingDownUntil: number | null;
  latencyMs: number | null;
  status: WholesalerStatus;
};

type BillsWholesaler = {
  providerId: string;
  label: string;
  priority: number;
  enabled: boolean;
  ok: boolean;
  domains: string[];
  latencyMs: number | null;
  balanceNgn: number | null;
  error: string | null;
  status: WholesalerStatus;
};

type EngineDiagnostics = {
  masterEnabled: boolean;
  redisCatalogCache: boolean;
  data: DataWholesaler[];
  bills: BillsWholesaler[];
  summary: {
    dataEnabled: number;
    dataHealthy: number;
    totalPlansCached: number;
    billsEnabled: number;
    billsHealthy: number;
  };
};

type PremblyTelemetry = {
  configured: boolean;
  mode: "SANDBOX" | "LIVE" | "UNCONFIGURED";
  status: WholesalerStatus;
  organisationName: string | null;
  balanceNgn: number | null;
  currency: string;
  isActive: boolean;
  isLocked: boolean;
  latencyMs: number | null;
  error: string | null;
  checkedAt: string;
};

type SamplePlan = {
  id: string;
  code: string;
  name: string;
  type: string;
  sizeMb: number;
  validityDays: number;
  price: number;
  networkCode: string;
  networkName: string;
};

type QuoteCandidate = {
  providerId: string;
  planCode: string;
  priceNgn: number;
  eligible: boolean;
  reason?: string;
};

type QuoteTestResult = {
  ok: boolean;
  latencyMs: number;
  retailPriceNgn?: number;
  planMeta?: {
    id: string;
    code: string;
    name: string;
    type: string;
    networkCode: string;
    sizeMb: number;
    validityDays: number;
  };
  quote?: {
    baselinePriceNgn: number | null;
    selected: QuoteCandidate | null;
    candidates: QuoteCandidate[];
    error?: string;
  };
  error?: string;
};

function fmtNgn(value: number): string {
  return `₦${value.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function statusPillClass(status: WholesalerStatus): string {
  switch (status) {
    case "HEALTHY":
      return "bg-green/12 text-green border-green/25";
    case "DEGRADED":
      return "bg-danger/10 text-danger border-danger/25";
    case "IDLE":
      return "bg-ink/5 text-ink/70 border-line";
    case "DISABLED":
      return "bg-ink/4 text-ink/40 border-line/70";
  }
}

export default function AdminProvidersPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [engine, setEngine] = useState<EngineDiagnostics | null>(null);
  const [prembly, setPrembly] = useState<PremblyTelemetry | null>(null);
  const [samplePlans, setSamplePlans] = useState<SamplePlan[]>([]);
  const [selectedNetwork, setSelectedNetwork] = useState<string>("ALL");
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [quoteResult, setQuoteResult] = useState<QuoteTestResult | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();
  const isDev = process.env.NODE_ENV === "development";

  const load = useCallback((probe = false, keepEngine = false) => {
    setLoadError(false);
    fetch(probe ? "/api/admin/providers?probe=1" : "/api/admin/providers")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        setProviders(d.providers || []);
        setLogs(d.logs || []);
        if (!keepEngine && d.engine) setEngine(d.engine);
        if (d.prembly) setPrembly(d.prembly);
        const plans: SamplePlan[] = d.samplePlans || [];
        setSamplePlans(plans);
        setSelectedPlanId((prev) =>
          prev && plans.some((p) => p.id === prev) ? prev : plans[0]?.id || ""
        );
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => load(false));
    return () => cancelAnimationFrame(frame);
  }, [load]);

  const filteredPlans = useMemo(() => {
    if (selectedNetwork === "ALL") return samplePlans;
    return samplePlans.filter((p) => p.networkCode === selectedNetwork);
  }, [samplePlans, selectedNetwork]);

  const activePlanId = useMemo(() => {
    if (filteredPlans.some((p) => p.id === selectedPlanId)) {
      return selectedPlanId;
    }
    return filteredPlans[0]?.id || "";
  }, [filteredPlans, selectedPlanId]);

  const sortedDataWholesalers = useMemo(() => {
    if (!engine) return [];
    return [...engine.data].sort((a, b) => Number(b.enabled) - Number(a.enabled));
  }, [engine]);

  function patch(id: string, body: Record<string, unknown>) {
    start(async () => {
      setError(null);
      setNotice(null);
      const res = await fetch("/api/admin/providers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Update failed");
        return;
      }
      load(false);
    });
  }

  function action(act: string) {
    start(async () => {
      setError(null);
      setNotice(null);
      const res = await fetch("/api/admin/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: act }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Action failed");
        return;
      }
      if (data.engine) setEngine(data.engine);
      if (data.prembly) setPrembly(data.prembly);
      if (act === "refresh_catalogs") {
        setNotice(
          `Catalogs refreshed (${data.engine?.summary?.totalPlansCached ?? 0} plans across ${data.engine?.summary?.dataHealthy ?? 0}/${data.engine?.summary?.dataEnabled ?? 0} data rails)`
        );
      } else if (act === "health") {
        setNotice("Live health probe completed across configured rails.");
      }
      load(false, Boolean(data.engine));
    });
  }

  async function runQuoteTest() {
    if (!activePlanId) return;
    setQuoting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "quote", planId: activePlanId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Route test failed");
        return;
      }
      setQuoteResult(data);
      if (data.engine) setEngine(data.engine);
      if (data.prembly) setPrembly(data.prembly);
    } catch {
      setError("Network error running route test");
    } finally {
      setQuoting(false);
    }
  }

  if (loading) {
    return <SkeletonPage variant="adminCards" />;
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Providers could not load"
        message="Unable to load VTU provider status. Please retry."
        onRetry={() => {
          setLoading(true);
          load(false);
        }}
      />
    );
  }

  const networkTabs = ["ALL", "MTN", "AIRTEL", "GLO", "9MOBILE"];

  return (
    <div className="space-y-4 lg:space-y-5">
      <AdminSubTabs tabs={INFRA_TABS} ariaLabel="Providers and rails sections" />
      <AdminPageHeader
        description="Live wholesaler wallet balances, data/bills health probes, and cheapest-route simulator."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => action("refresh_catalogs")}
              disabled={pending}
            >
              {pending ? "Probing…" : "Refresh catalogs"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => action("health")}
              disabled={pending}
            >
              Health check
            </Button>
            {isDev && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => action("simulate_failure")}
                disabled={pending}
              >
                Sim failure
              </Button>
            )}
          </div>
        }
      />

      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-sm text-green" role="status">
          {notice}
        </p>
      )}

      {engine && (
        <Reveal delay={60}>
          {(() => {
            const balanceMap = new Map<string, number>();
            for (const d of engine.data) {
              if (d.enabled && d.balanceNgn != null) balanceMap.set(d.providerId, d.balanceNgn);
            }
            for (const b of engine.bills) {
              if (b.enabled && b.balanceNgn != null && !balanceMap.has(b.providerId)) {
                balanceMap.set(b.providerId, b.balanceNgn);
              }
            }
            const totalFloat = [...balanceMap.values()].reduce((s, v) => s + v, 0);
            return (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="erp-hero-card rounded-2xl p-4 text-paper sm:p-5 lg:col-span-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-amber lg:text-[11px]">
                      Total Provider Float
                    </p>
                    <span className="font-mono-num shrink-0 whitespace-nowrap rounded-full border border-[#34d399]/30 bg-[#168653]/30 px-2.5 py-0.5 text-[10px] font-semibold text-[#6ee7b7]">
                      Alrahuz #1 Primary
                    </span>
                  </div>
                  <p className="font-num mt-2 break-words text-2xl font-bold leading-none tracking-[-0.04em] text-white sm:text-[28px] xl:text-[34px]">
                    {formatNaira(totalFloat)}
                  </p>
                  <p className="mt-2 text-xs text-white/75">
                    <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
                    Data {engine.summary.dataHealthy}/{engine.summary.dataEnabled} · Bills{" "}
                    {engine.summary.billsHealthy}/{engine.summary.billsEnabled} healthy · Auto-cheapest routing ON
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 lg:col-span-7 lg:grid-cols-3 lg:gap-3">
                  <div className="erp-card flex flex-col justify-between p-3.5 lg:p-4">
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/50 lg:text-[11px]">
                      Active Catalog
                    </p>
                    <p className="font-num mt-1.5 truncate text-lg font-bold tracking-[-0.03em] text-ink sm:text-xl lg:text-[22px]">
                      {engine.summary.totalPlansCached.toLocaleString()} plans
                    </p>
                    <p className="mt-1 text-[11px] text-ink/55 lg:text-xs">
                      Live normalized SKUs
                    </p>
                  </div>
                  <div className="erp-card flex flex-col justify-between p-3.5 lg:p-4">
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/50 lg:text-[11px]">
                      Bills &amp; Airtime
                    </p>
                    <p className="font-num mt-1.5 text-lg font-bold tracking-[-0.03em] text-ink sm:text-xl lg:text-[22px]">
                      {engine.summary.billsHealthy}
                      <span className="text-sm font-medium text-ink/45">
                        /{engine.summary.billsEnabled}
                      </span>
                    </p>
                    <p className="mt-1 truncate text-[11px] text-ink/55 lg:text-xs">
                      Alrahuz → VTpass → CK
                    </p>
                  </div>
                  <div className="erp-card col-span-2 flex flex-col justify-between p-3.5 lg:col-span-1 lg:p-4">
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/50 lg:text-[11px]">
                      Catalog Cache
                    </p>
                    <p className="font-mono-num mt-1.5 text-lg font-semibold text-ink sm:text-xl">
                      {engine.redisCatalogCache ? "Redis" : "Memory"}
                    </p>
                    <p className="mt-1 text-[11px] text-ink/55 lg:text-xs">
                      {engine.redisCatalogCache
                        ? "Shared across serverless"
                        : "Per-instance TTL"}
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}
        </Reveal>
      )}

      {prembly && (
        <Reveal delay={80}>
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono-num text-[11px] font-semibold tracking-widest text-ink/55 lg:text-xs">
                IDENTITY VERIFICATION RAIL (PREMBLY)
              </h2>
              <span className="text-xs text-ink/50">
                NIN · NIN by Phone · BVN · TIN · CAC · FRSC Plate
              </span>
            </div>
            <Card className="p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-ink">
                      {prembly.organisationName || "Prembly Identitypass"}
                    </p>
                    <span
                      className={`font-mono-num rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusPillClass(prembly.status)}`}
                    >
                      {prembly.status}
                    </span>
                    <span
                      className={
                        prembly.mode === "LIVE"
                          ? "font-mono-num rounded-full border border-green/25 bg-green/10 px-2 py-0.5 text-[10px] font-semibold text-green"
                          : "font-mono-num rounded-full border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-800"
                      }
                    >
                      {prembly.mode}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink/58">
                    {prembly.error
                      ? prembly.error
                      : prembly.mode === "SANDBOX"
                        ? "Connected to Prembly Sandbox (test_sk_). Swap to live_sk_ in Vercel when ready for live billing."
                        : "Live verification wallet connected — billing_info cost auto-tracked per lookup."}
                  </p>
                </div>
                <div className="flex items-center gap-4 sm:text-right">
                  <div>
                    <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink/48">
                      Prembly Wallet
                    </p>
                    <p className="font-num text-lg font-bold tracking-[-0.03em] text-ink">
                      {prembly.balanceNgn != null
                        ? fmtNgn(prembly.balanceNgn)
                        : "—"}
                    </p>
                  </div>
                  {prembly.latencyMs != null && (
                    <div>
                      <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink/48">
                        Latency
                      </p>
                      <p className="font-mono-num text-xs font-semibold text-ink/75">
                        {prembly.latencyMs}ms
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </section>
        </Reveal>
      )}

      {engine && (
        <Reveal delay={100}>
          <section className="space-y-3">
            <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
              <h2 className="font-mono-num text-[11px] font-semibold tracking-widest text-ink/55 lg:text-xs">
                DATA WHOLESALERS (PRICE-AWARE ROUTING)
              </h2>
              <span className="text-xs text-ink/50">
                Alrahuz baseline + automatic fallback
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {sortedDataWholesalers.map((w) => (
                <Card
                  key={w.providerId}
                  className={`p-3.5 lg:p-4 xl:p-5 ${w.enabled ? "" : "opacity-65"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{w.label}</p>
                      <p className="font-mono-num truncate text-[11px] uppercase text-ink/50">
                        {w.providerId}
                      </p>
                    </div>
                    <span
                      className={`font-mono-num shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wider lg:text-[11px] ${statusPillClass(w.status)}`}
                    >
                      {w.status}
                    </span>
                  </div>

                  <div className="font-mono-num mt-3 grid grid-cols-2 gap-2.5 text-xs lg:text-[13px]">
                    <div className="min-w-0">
                      <span className="block text-[10px] text-ink/48 lg:text-[11px]">PLANS</span>
                      <span className="font-semibold text-ink">
                        {w.planCount}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] text-ink/48 lg:text-[11px]">BALANCE</span>
                      <span className="block truncate font-semibold text-ink">
                        {w.balanceNgn != null ? fmtNgn(w.balanceNgn) : "—"}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] text-ink/48 lg:text-[11px]">LATENCY</span>
                      <span className="text-ink/80">
                        {w.latencyMs != null ? `${w.latencyMs}ms` : "—"}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] text-ink/48 lg:text-[11px]">FETCHED</span>
                      <span className="block truncate text-ink/80">
                        {w.fetchedAt
                          ? formatNigeriaDateTime(new Date(w.fetchedAt).toISOString())
                          : "Never"}
                      </span>
                    </div>
                  </div>

                  {w.lastError && (
                    <p className="mt-2.5 break-words rounded-lg bg-danger/6 px-2.5 py-1.5 text-[11px] leading-snug text-danger lg:text-xs">
                      {w.lastError}
                    </p>
                  )}
                </Card>
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {engine && (
        <Reveal delay={130}>
          <section className="space-y-3">
            <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
              <h2 className="font-mono-num text-[11px] font-semibold tracking-widest text-ink/55 lg:text-xs">
                BILLS &amp; AIRTIME WHOLESALERS (ORDERED FAILOVER)
              </h2>
              <span className="text-xs text-ink/50">
                {engine.bills.map((b) => b.label.split(" ")[0]).join(" → ")}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {engine.bills.map((b) => (
                <Card
                  key={b.providerId}
                  className={`p-3.5 lg:p-4 xl:p-5 ${b.enabled ? "" : "opacity-65"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">
                        {b.label}{" "}
                        <span className="font-mono-num text-[10px] font-medium text-ink/50 lg:text-[11px]">
                          #{b.priority} {b.priority === 1 ? "PRIMARY" : "FALLBACK"}
                        </span>
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-ink/55 lg:text-xs">
                        {b.domains.join(" · ")}
                      </p>
                    </div>
                    <span
                      className={`font-mono-num shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wider lg:text-[11px] ${statusPillClass(b.status)}`}
                    >
                      {b.status}
                    </span>
                  </div>

                  <div className="font-mono-num mt-3 grid grid-cols-2 gap-2.5 text-xs lg:text-[13px]">
                    <div className="min-w-0">
                      <span className="block text-[10px] text-ink/48 lg:text-[11px]">WALLET</span>
                      <span className="block truncate font-semibold text-ink">
                        {b.balanceNgn != null ? fmtNgn(b.balanceNgn) : "—"}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] text-ink/48 lg:text-[11px]">LATENCY</span>
                      <span className="text-ink/80">
                        {b.latencyMs != null ? `${b.latencyMs}ms` : "—"}
                      </span>
                    </div>
                  </div>

                  {b.error && (
                    <p className="mt-2.5 break-words rounded-lg bg-danger/6 px-2.5 py-1.5 text-[11px] leading-snug text-danger lg:text-xs">
                      {b.error}
                    </p>
                  )}
                </Card>
              ))}
            </div>
          </section>
        </Reveal>
      )}

      {samplePlans.length > 0 && (
        <Reveal delay={150}>
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono-num text-[11px] font-semibold tracking-widest text-ink/55 lg:text-xs">
                LIVE ROUTE INSPECTOR (READ-ONLY QUOTE)
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {networkTabs.map((net) => (
                  <button
                    key={net}
                    type="button"
                    onClick={() => setSelectedNetwork(net)}
                    className={`font-mono-num min-h-8 rounded-full px-3 py-1 text-[11px] font-semibold transition lg:text-xs ${
                      selectedNetwork === net
                        ? "bg-ink text-paper"
                        : "bg-ink/5 text-ink/65 hover:bg-ink/10"
                    }`}
                  >
                    {net}
                  </button>
                ))}
              </div>
            </div>

            <Card className="space-y-4 p-4 sm:p-5">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <select
                  value={activePlanId}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                  className="h-10 w-full min-w-0 flex-1 rounded-xl border border-line bg-paper px-3 text-base text-ink outline-none focus:border-green lg:text-sm"
                >
                  {filteredPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.networkCode} · {p.name} ({p.type}, {p.validityDays}d) — Retail ₦
                      {p.price.toLocaleString()}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="primary"
                  className="h-10 w-full shrink-0 rounded-xl px-4 sm:w-auto"
                  onClick={runQuoteTest}
                  disabled={quoting || !activePlanId}
                >
                  {quoting ? "Testing…" : "Test route"}
                </Button>
              </div>

              {quoteResult && (
                <div className="space-y-3 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span
                        className={`font-mono-num rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                          quoteResult.ok
                            ? "border-green/25 bg-green/12 text-green"
                            : "border-danger/25 bg-danger/10 text-danger"
                        }`}
                      >
                        {quoteResult.ok ? "ROUTABLE" : "UNROUTABLE"}
                      </span>
                      {quoteResult.quote?.selected ? (
                        <span className="font-semibold text-ink">
                          Winner:{" "}
                          <span className="uppercase">
                            {quoteResult.quote.selected.providerId}
                          </span>{" "}
                          @ {fmtNgn(quoteResult.quote.selected.priceNgn)}
                        </span>
                      ) : (
                        <span className="text-danger">
                          {quoteResult.error || "No eligible provider"}
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num text-xs text-ink/45">
                      {quoteResult.latencyMs}ms
                    </span>
                  </div>

                  {quoteResult.quote?.selected &&
                    quoteResult.retailPriceNgn != null && (
                      <div className="font-mono-num flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink/70">
                        <span>
                          Retail: <strong>{fmtNgn(quoteResult.retailPriceNgn)}</strong>
                        </span>
                        <span>
                          Margin:{" "}
                          <strong
                            className={
                              quoteResult.retailPriceNgn -
                                quoteResult.quote.selected.priceNgn >=
                              0
                                ? "text-green"
                                : "text-danger"
                            }
                          >
                            {fmtNgn(
                              quoteResult.retailPriceNgn -
                                quoteResult.quote.selected.priceNgn
                            )}
                          </strong>
                        </span>
                        <span>
                          Alrahuz baseline:{" "}
                          <strong>
                            {quoteResult.quote.baselinePriceNgn != null
                              ? fmtNgn(quoteResult.quote.baselinePriceNgn)
                              : "Missing (fallback active)"}
                          </strong>
                        </span>
                      </div>
                    )}

                  {quoteResult.quote && quoteResult.quote.candidates.length > 0 && (
                    <div
                      role="region"
                      aria-label="Route quote candidates"
                      tabIndex={0}
                      className="overflow-x-auto"
                    >
                      <table className="w-full min-w-[560px] text-left text-xs lg:text-[13px]">
                        <thead>
                          <tr className="font-mono-num border-b border-line text-[10px] text-ink/50 lg:text-[11px]">
                            <th className="whitespace-nowrap py-2 pr-3">PROVIDER</th>
                            <th className="whitespace-nowrap py-2 pr-3">PLAN CODE</th>
                            <th className="whitespace-nowrap py-2 pr-3">WHOLESALE</th>
                            <th className="whitespace-nowrap py-2 pr-3">ELIGIBLE</th>
                            <th className="whitespace-nowrap py-2">REASON</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line/60">
                          {quoteResult.quote.candidates.map((c) => (
                            <tr key={`${c.providerId}-${c.planCode || "none"}`}>
                              <td className="font-mono-num whitespace-nowrap py-2 pr-3 font-semibold uppercase">
                                {c.providerId}
                              </td>
                              <td className="font-mono-num whitespace-nowrap py-2 pr-3 text-ink/70">
                                {c.planCode || "—"}
                              </td>
                              <td className="font-mono-num whitespace-nowrap py-2 pr-3 tabular-nums">
                                {Number.isFinite(c.priceNgn)
                                  ? fmtNgn(c.priceNgn)
                                  : "—"}
                              </td>
                              <td className="whitespace-nowrap py-2 pr-3">
                                <span
                                  className={
                                    c.eligible ? "font-semibold text-green" : "text-ink/45"
                                  }
                                >
                                  {c.eligible ? "Yes" : "No"}
                                </span>
                              </td>
                              <td className="font-mono-num py-2 text-ink/60">
                                {c.reason || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </section>
        </Reveal>
      )}

      <Reveal delay={180}>
        <section className="space-y-2.5">
          <h2 className="font-mono-num text-[11px] font-semibold tracking-widest text-ink/55 lg:text-xs">
            REGISTERED ROUTER RAILS
          </h2>
          <ul className="space-y-2.5">
            {providers.map((p) => (
              <Card
                as="li"
                key={p.id}
                className="surface-interactive flex flex-wrap items-center justify-between gap-3 p-3.5 lg:p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">
                    {p.name}{" "}
                    <span className="font-mono-num text-xs font-normal text-ink/50">
                      {p.code}
                    </span>
                  </p>
                  <p className="font-mono-num mt-0.5 text-xs text-ink/55">
                    {p.role} · priority {p.priority} · success {p.successRate}%
                    {p.lastHealth
                      ? ` · health ${formatNigeriaDateTime(p.lastHealth)}`
                      : ""}
                  </p>
                </div>
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                  <Button
                    size="sm"
                    variant={p.isActive ? "primary" : "ghost"}
                    onClick={() => patch(p.id, { isActive: !p.isActive })}
                  >
                    {p.isActive ? "Active" : "Inactive"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      patch(p.id, {
                        role: p.role === "PRIMARY" ? "FALLBACK" : "PRIMARY",
                      })
                    }
                  >
                    Make {p.role === "PRIMARY" ? "fallback" : "primary"}
                  </Button>
                </div>
              </Card>
            ))}
          </ul>
        </section>
      </Reveal>

      <Reveal delay={220}>
        <section>
          <h2 className="font-mono-num mb-2 text-[11px] font-semibold tracking-widest text-ink/55 lg:text-xs">
            PROVIDER LOGS
          </h2>
          <Card as="ul" className="max-h-72 divide-y divide-line overflow-y-auto lg:max-h-96">
            {logs.map((l) => (
              <li key={l.id} className="break-words px-3.5 py-2.5 text-xs lg:text-[13px]">
                <span className="font-mono-num text-[11px] text-ink/48 lg:text-xs">
                  {formatNigeriaDateTime(l.createdAt)}
                </span>{" "}
                <strong>{l.provider}</strong> {l.action}{" "}
                <span className={l.success ? "font-semibold text-green" : "font-semibold text-danger"}>
                  {l.success ? "OK" : "FAIL"}
                </span>
                {l.latencyMs != null && (
                  <span className="font-mono-num text-[11px] text-ink/45">
                    {" "}
                    {l.latencyMs}ms
                  </span>
                )}
                {l.error && (
                  <span className="mt-1 block break-words text-xs text-danger">{l.error}</span>
                )}
              </li>
            ))}
            {logs.length === 0 && (
              <li className="px-4 py-6 text-sm text-ink/50">No logs yet</li>
            )}
          </Card>
        </section>
      </Reveal>
    </div>
  );
}
