"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, INFRA_TABS } from "@/components/admin/AdminSubTabs";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { Button } from "@/components/ui/Button";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Gateway = {
  key: string;
  code: string;
  name: string;
  enabled: boolean;
  mode: string;
  envConfigured: boolean;
  paymentMode: string;
};

export default function AdminGatewaysPage() {
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [paymentMode, setPaymentMode] = useState("simulate");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();

  const load = useCallback(() => {
    setLoadError(false);
    fetch("/api/admin/gateways")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        setGateways(d.gateways || []);
        setPaymentMode(d.paymentMode || "simulate");
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => load());
    return () => cancelAnimationFrame(frame);
  }, [load]);

  function toggle(g: Gateway) {
    start(async () => {
      setMsg(null);
      setError(null);
      const res = await fetch("/api/admin/gateways", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: g.key, enabled: !g.enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Update failed");
        return;
      }
      setMsg(`${g.name} ${!g.enabled ? "enabled" : "disabled"}`);
      load();
    });
  }

  if (loading) {
    return <SkeletonPage variant="adminCards" />;
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Payment gateways could not load"
        message="Unable to load gateway status. Please retry."
        onRetry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <AdminSubTabs tabs={INFRA_TABS} ariaLabel="Providers and rails sections" />
      <AdminPageHeader
        description="Payrant, Monnify, Paystack, and Flutterwave toggles (secrets remain encrypted in environment variables)."
      />

      <div className="surface flex items-center justify-between gap-3 px-4 py-3 lg:max-w-md">
        <div className="min-w-0">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/50 lg:text-[11px]">
            RUNTIME PAYMENT_MODE
          </p>
          <p className="font-mono-num mt-0.5 text-sm font-semibold uppercase text-ink">
            {paymentMode}
          </p>
        </div>
        <StatusBadge status={paymentMode} size="xs" />
      </div>

      {error && <p className="text-xs font-medium text-danger sm:text-sm" role="alert">{error}</p>}
      {msg && <p className="text-xs font-medium text-green sm:text-sm" role="status">{msg}</p>}

      <MobileOnly>
        <ul className="space-y-2.5">
          {gateways.map((g) => (
            <li key={g.key} className="surface p-3.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-ink">{g.name}</p>
                  <p className="font-mono-num mt-0.5 truncate text-[11px] text-ink/55">
                    {g.envConfigured ? "ENV KEYS SET" : "NO ENV KEYS"} · {g.mode}
                  </p>
                </div>
                <StatusBadge status={g.enabled ? "ENABLED" : "DISABLED"} label={g.enabled ? "ON" : "OFF"} size="xs" />
              </div>
              <Button
                size="sm"
                className="mt-3 w-full"
                variant={g.enabled ? "secondary" : "primary"}
                disabled={pending}
                onClick={() => toggle(g)}
              >
                {g.enabled ? "Disable gateway" : "Enable gateway"}
              </Button>
            </li>
          ))}
        </ul>
      </MobileOnly>

      <DesktopOnly>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {gateways.map((g) => (
            <Card key={g.key} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold tracking-[-0.02em] text-ink xl:text-lg">
                      {g.name}
                    </p>
                    <p className="font-mono-num mt-1 truncate text-xs text-ink/52">
                      CODE · {g.code}
                    </p>
                  </div>
                  <StatusBadge
                    status={g.enabled ? "ENABLED" : "DISABLED"}
                    size="xs"
                  />
                </div>
                <ul className="font-mono-num mt-4 space-y-1.5 border-t border-line/70 pt-3 text-xs text-ink/60">
                  <li className="flex items-center justify-between gap-2">
                    <span className="text-ink/45">ENV</span>
                    <span className={g.envConfigured ? "font-semibold text-green" : "text-ink/60"}>
                      {g.envConfigured ? "configured" : "missing keys"}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-2">
                    <span className="text-ink/45">MODE</span>
                    <span className="uppercase">{g.mode}</span>
                  </li>
                </ul>
              </div>
              <Button
                size="sm"
                className="mt-5 w-full"
                variant={g.enabled ? "secondary" : "primary"}
                disabled={pending}
                onClick={() => toggle(g)}
              >
                {g.enabled ? "Disable gateway" : "Enable gateway"}
              </Button>
            </Card>
          ))}
        </div>
      </DesktopOnly>
    </div>
  );
}
