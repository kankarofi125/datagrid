"use client";

import { formatNigeriaDateTime } from "@/lib/time";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { LoadError, Notice, Switch, TABLE_DENSE } from "@/components/admin/tables";
import { ProvidersSkeleton } from "@/components/admin/ConfigSkeletons";
import { AdminPanel, EmptyState } from "@/components/admin/ui";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Select } from "@/components/ui/Select";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ChipFilter } from "@/components/admin/tables";
import { cn } from "@/lib/cn";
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

const NETWORK_LABELS: Record<string, string> = {
  ALL: "All networks",
  MTN: "MTN",
  AIRTEL: "Airtel",
  GLO: "Glo",
  "9MOBILE": "9mobile",
};

/** StatusBadge words for wholesaler health. */
function HealthBadge({ status }: { status: WholesalerStatus }) {
  return <StatusBadge status={status} size="xs" />;
}

function Metric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink/65">{label}</dt>
      <dd className="num mt-0.5 break-words text-[13px] font-semibold text-ink">{value}</dd>
    </div>
  );
}

function ProviderError({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-3 break-words rounded-control bg-danger-soft px-3 py-2 text-xs text-danger">
      {children}
    </p>
  );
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
          `Catalogs refreshed (${data.engine?.summary?.totalPlansCached ?? 0} plans across ${data.engine?.summary?.dataHealthy ?? 0}/${data.engine?.summary?.dataEnabled ?? 0} data providers)`
        );
      } else if (act === "health") {
        setNotice("Health check completed for all configured providers.");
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
    return <ProvidersSkeleton />;
  }

  if (loadError) {
    return (
      <LoadError
        title="Providers could not load"
        message="Check your connection and try again."
        onRetry={() => {
          setLoading(true);
          load(false);
        }}
      />
    );
  }

  const networkTabs = ["ALL", "MTN", "AIRTEL", "GLO", "9MOBILE"];

  const balances = new Map<string, number>();
  if (engine) {
    for (const d of engine.data) {
      if (d.enabled && d.balanceNgn != null) balances.set(d.providerId, d.balanceNgn);
    }
    for (const b of engine.bills) {
      if (b.enabled && b.balanceNgn != null && !balances.has(b.providerId)) {
        balances.set(b.providerId, b.balanceNgn);
      }
    }
  }
  const totalBalance = [...balances.values()].reduce((sum, v) => sum + v, 0);
  const failedLogs = logs.filter((l) => !l.success).length;

  /** Balance and latency exist only where the engine reports the same code. */
  function liveFor(code: string) {
    const id = code.toLowerCase();
    if (id === "prembly") return prembly;
    return (
      engine?.data.find((w) => w.providerId === id) ??
      engine?.bills.find((w) => w.providerId === id) ??
      null
    );
  }

  return (
    <div className="rise-group space-y-gutter">
      <AdminPageHeader
        title="Providers"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className="max-lg:h-11"
              onClick={() => action("refresh_catalogs")}
              disabled={pending}
            >
              <Icon name="refresh" size={16} />
              {pending ? "Checking…" : "Refresh catalogs"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="max-lg:h-11"
              onClick={() => action("health")}
              disabled={pending}
            >
              Health check
            </Button>
            {isDev && (
              <Button
                size="sm"
                variant="ghost"
                className="max-lg:h-11"
                onClick={() => action("simulate_failure")}
                disabled={pending}
              >
                Sim failure
              </Button>
            )}
          </div>
        }
      />

      <Notice tone="danger">{error}</Notice>
      <Notice tone="success">{error ? null : notice}</Notice>

      {engine && (
        <div className="bento grid-cols-1 lg:grid-cols-12">
          <section aria-label="Total provider balance" className="forest-card grid-mark p-5 lg:col-span-5">
            <p className="text-[13px] font-semibold text-ink/76">Total provider balance</p>
            <p className="num display mt-1 break-words text-[40px] text-ink">
              {formatNaira(totalBalance)}
            </p>
            <p className="mt-2 text-xs text-ink/76">
              Across {balances.size} {balances.size === 1 ? "provider" : "providers"} reporting a balance
            </p>
          </section>
          <dl className="surface grid grid-cols-2 gap-4 p-4 sm:grid-cols-4 lg:col-span-7 lg:grid-cols-2 lg:p-5 xl:grid-cols-4 xl:items-center">
            <Metric label="Data healthy" value={`${engine.summary.dataHealthy} of ${engine.summary.dataEnabled}`} />
            <Metric label="Bills healthy" value={`${engine.summary.billsHealthy} of ${engine.summary.billsEnabled}`} />
            <Metric label="Plans cached" value={engine.summary.totalPlansCached.toLocaleString()} />
            <Metric label="Catalog cache" value={engine.redisCatalogCache ? "Redis (shared)" : "Memory (per server)"} />
          </dl>
        </div>
      )}

      <AdminPanel title="Routing order" description="Registered providers, in priority order." flush>
        {providers.length === 0 ? (
          <EmptyState icon="server" title="No providers registered" />
        ) : (
          <ol>
            {providers.map((p, index) => {
              const live = liveFor(p.code);
              return (
                <li
                  key={p.id}
                  className="flex flex-col gap-3 border-b border-line px-4 py-3.5 last:border-0 lg:px-5 xl:flex-row xl:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="num grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-well text-sm font-semibold text-ink">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-ink">
                        {p.name}
                        <span
                          className={cn(
                            "rounded-lg px-2 py-0.5 text-[11px] font-semibold",
                            p.role === "PRIMARY" ? "bg-forest text-white" : "bg-well text-ink/72"
                          )}
                        >
                          {p.role === "PRIMARY" ? "Primary" : p.role === "FALLBACK" ? "Fallback" : p.role}
                        </span>
                      </p>
                      <p className="num text-xs text-ink/65">
                        {p.code} · priority {p.priority}
                        {p.lastHealth ? ` · checked ${formatNigeriaDateTime(p.lastHealth)}` : ""}
                      </p>
                    </div>
                  </div>
                  <dl className="grid grid-cols-3 gap-3 xl:w-80">
                    <Metric label="Success rate" value={`${p.successRate}%`} />
                    <Metric label="Balance" value={live?.balanceNgn != null ? fmtNgn(live.balanceNgn) : "—"} />
                    <Metric label="Latency" value={live?.latencyMs != null ? `${live.latencyMs}ms` : "—"} />
                  </dl>
                  <div className="flex items-center justify-between gap-3 xl:w-56 xl:justify-end">
                    <span className="flex items-center gap-1 text-xs font-semibold text-ink/72">
                      <Switch
                        checked={p.isActive}
                        onChange={() => patch(p.id, { isActive: !p.isActive })}
                        label={`${p.name} active`}
                      />
                      {p.isActive ? "Active" : "Inactive"}
                    </span>
                    <Button
                      size="sm"
                      variant="soft"
                      className="max-lg:h-11"
                      onClick={() =>
                        patch(p.id, {
                          role: p.role === "PRIMARY" ? "FALLBACK" : "PRIMARY",
                        })
                      }
                    >
                      Make {p.role === "PRIMARY" ? "fallback" : "primary"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </AdminPanel>

      {engine && (
        <section className="space-y-gutter">
          <div className="px-1 pt-2">
            <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Data providers</h2>
            <p className="text-xs text-ink/65">The cheapest eligible price wins, with Alrahuz as the baseline.</p>
          </div>
          <ul className="bento grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
            {sortedDataWholesalers.map((w) => (
              <li key={w.providerId} className="surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{w.label}</p>
                    <p className="truncate text-xs text-ink/65">{w.providerId}</p>
                  </div>
                  <HealthBadge status={w.status} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3">
                  <Metric label="Balance" value={w.balanceNgn != null ? fmtNgn(w.balanceNgn) : "—"} />
                  <Metric label="Latency" value={w.latencyMs != null ? `${w.latencyMs}ms` : "—"} />
                  <Metric label="Plans" value={w.planCount} />
                  <Metric
                    label="Fetched"
                    value={
                      w.fetchedAt
                        ? formatNigeriaDateTime(new Date(w.fetchedAt).toISOString())
                        : "Never"
                    }
                  />
                </dl>
                {w.lastError && <ProviderError>{w.lastError}</ProviderError>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {engine && (
        <section className="space-y-gutter">
          <div className="px-1 pt-2">
            <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Bills and airtime providers</h2>
            <p className="text-xs text-ink/65">
              Tried in order: {engine.bills.map((b) => b.label.split(" ")[0]).join(", then ")}.
            </p>
          </div>
          <ul className="bento grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
            {engine.bills.map((b) => (
              <li key={b.providerId} className="surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{b.label}</p>
                    <p className="text-xs text-ink/65">
                      #{b.priority} {b.priority === 1 ? "primary" : "fallback"}
                    </p>
                  </div>
                  <HealthBadge status={b.status} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3">
                  <Metric label="Balance" value={b.balanceNgn != null ? fmtNgn(b.balanceNgn) : "—"} />
                  <Metric label="Latency" value={b.latencyMs != null ? `${b.latencyMs}ms` : "—"} />
                </dl>
                <p className="mt-2.5 text-xs text-ink/65">Handles {b.domains.join(", ")}</p>
                {b.error && <ProviderError>{b.error}</ProviderError>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {prembly && (
        <AdminPanel
          title="Identity verification (Prembly)"
          description="NIN, NIN by phone, BVN, TIN, CAC and FRSC plate checks."
          actions={
            <>
              <HealthBadge status={prembly.status} />
              <StatusBadge
                status={prembly.mode === "LIVE" ? "LIVE" : prembly.mode === "SANDBOX" ? "SIMULATE" : "OFF"}
                label={
                  prembly.mode === "LIVE" ? "Live" : prembly.mode === "SANDBOX" ? "Sandbox" : "Not configured"
                }
                size="xs"
              />
            </>
          }
        >
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Metric label="Account" value={prembly.organisationName || "Prembly Identitypass"} />
            <Metric label="Wallet balance" value={prembly.balanceNgn != null ? fmtNgn(prembly.balanceNgn) : "—"} />
            <Metric label="Latency" value={prembly.latencyMs != null ? `${prembly.latencyMs}ms` : "—"} />
          </dl>
          <p className={cn("mt-3 break-words text-xs", prembly.error ? "text-danger" : "text-ink/65")}>
            {prembly.error
              ? prembly.error
              : prembly.mode === "SANDBOX"
                ? "Connected to the Prembly sandbox with a test key. Add the live key when ready for live billing."
                : "Live verification wallet connected. The cost of each lookup is recorded."}
          </p>
        </AdminPanel>
      )}

      {samplePlans.length > 0 && (
        <AdminPanel title="Test a route" description="Asks every provider for a price. Nothing is bought.">
          <div className="space-y-3">
            <ChipFilter
              label="Network"
              value={selectedNetwork}
              onChange={setSelectedNetwork}
              options={networkTabs.map((net) => ({ value: net, label: NETWORK_LABELS[net] ?? net }))}
            />
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Select
                aria-label="Plan to test"
                value={activePlanId}
                onChange={(e) => setSelectedPlanId(e.target.value)}
                fieldSize="sm"
                wrapperClassName="flex-1"
                className="h-11!"
              >
                {filteredPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.networkCode} · {p.name} ({p.type}, {p.validityDays}d), retail ₦
                    {p.price.toLocaleString()}
                  </option>
                ))}
              </Select>
              <Button variant="secondary" onClick={runQuoteTest} disabled={quoting || !activePlanId}>
                {quoting ? "Testing…" : "Test route"}
              </Button>
            </div>

            {quoteResult && (
              <div className="space-y-3 border-t border-line pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[13px]">
                    <StatusBadge
                      status={quoteResult.ok ? "ROUTABLE" : "UNROUTABLE"}
                      label={quoteResult.ok ? "Routable" : "No route"}
                      size="xs"
                    />
                    {quoteResult.quote?.selected ? (
                      <span className="font-semibold text-ink">
                        Cheapest: {quoteResult.quote.selected.providerId} at{" "}
                        <span className="num">{fmtNgn(quoteResult.quote.selected.priceNgn)}</span>
                      </span>
                    ) : (
                      <span className="text-danger">{quoteResult.error || "No eligible provider"}</span>
                    )}
                  </div>
                  <span className="num text-xs text-ink/65">{quoteResult.latencyMs}ms</span>
                </div>

                {quoteResult.quote?.selected && quoteResult.retailPriceNgn != null && (
                  <dl className="grid grid-cols-3 gap-3">
                    <Metric label="Retail" value={fmtNgn(quoteResult.retailPriceNgn)} />
                    <Metric
                      label="Margin"
                      value={
                        <span
                          className={
                            quoteResult.retailPriceNgn - quoteResult.quote.selected.priceNgn >= 0
                              ? "text-success"
                              : "text-danger"
                          }
                        >
                          {fmtNgn(quoteResult.retailPriceNgn - quoteResult.quote.selected.priceNgn)}
                        </span>
                      }
                    />
                    <Metric
                      label="Alrahuz baseline"
                      value={
                        quoteResult.quote.baselinePriceNgn != null
                          ? fmtNgn(quoteResult.quote.baselinePriceNgn)
                          : "Missing, using fallback"
                      }
                    />
                  </dl>
                )}

                {quoteResult.quote && quoteResult.quote.candidates.length > 0 && (
                  <ul aria-label="Route quote candidates" className="rounded-control bg-well">
                    {quoteResult.quote.candidates.map((c) => (
                      <li
                        key={`${c.providerId}-${c.planCode || "none"}`}
                        className="flex items-start justify-between gap-3 border-b border-line px-3 py-2.5 text-[13px] last:border-0"
                      >
                        <span className="min-w-0">
                          <span className="block font-semibold text-ink">{c.providerId}</span>
                          <span className="block break-words text-xs text-ink/65">
                            {c.planCode || "No plan code"}
                            {c.reason ? ` · ${c.reason}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="num block font-semibold text-ink">
                            {Number.isFinite(c.priceNgn) ? fmtNgn(c.priceNgn) : "—"}
                          </span>
                          <span className={cn("block text-xs", c.eligible ? "text-success" : "text-ink/65")}>
                            {c.eligible ? "Eligible" : "Not eligible"}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </AdminPanel>
      )}

      <details className="smooth-details surface group overflow-hidden">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 lg:px-5">
          <span>
            <span className="block text-[17px] font-bold tracking-[-0.02em] text-ink">Provider logs</span>
            <span className="block text-xs text-ink/65">
              {logs.length} recent, {failedLogs} failed
            </span>
          </span>
          <Icon name="chevron-down" size={18} className="text-ink/65 transition-transform group-open:rotate-180" />
        </summary>
        {logs.length === 0 ? (
          <EmptyState icon="activity" title="No logs yet" className="border-t border-line" />
        ) : (
          <div
            role="region"
            aria-label="Provider logs"
            tabIndex={0}
            className={cn("max-h-96 overflow-y-auto border-t border-line [&_th]:bg-card", TABLE_DENSE)}
          >
            <table className="data-table table-fixed">
              <thead>
                <tr>
                  <th scope="col" className="sticky top-0">Event</th>
                  <th scope="col" className="sticky top-0 hidden w-44 md:table-cell">Time</th>
                  <th scope="col" className="amount sticky top-0 hidden w-24 md:table-cell">Latency</th>
                  <th scope="col" className="amount sticky top-0 w-28">Result</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="break-words">
                      <span className="font-semibold text-ink">{l.provider}</span> {l.action}
                      <span className="num block text-xs text-ink/65 md:hidden">
                        {formatNigeriaDateTime(l.createdAt)}
                        {l.latencyMs != null ? ` · ${l.latencyMs}ms` : ""}
                      </span>
                      {l.error && <span className="block break-words text-xs text-danger">{l.error}</span>}
                    </td>
                    <td className="num hidden md:table-cell">{formatNigeriaDateTime(l.createdAt)}</td>
                    <td className="amount num hidden md:table-cell">
                      {l.latencyMs != null ? `${l.latencyMs}ms` : "—"}
                    </td>
                    <td className="amount">
                      <StatusBadge
                        status={l.success ? "HEALTHY" : "FAILED"}
                        label={l.success ? "OK" : "Failed"}
                        size="xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </div>
  );
}
