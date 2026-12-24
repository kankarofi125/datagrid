"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { LoadError, Notice, PageSkeleton, Switch } from "@/components/admin/tables";

type Gateway = {
  key: string;
  code: string;
  name: string;
  enabled: boolean;
  mode: string;
  envConfigured: boolean;
  paymentMode: string;
};

/** What each switch controls for customers. */
const CONSEQUENCES: Record<string, { use: string; off: string }> = {
  payrant: {
    use: "Dedicated bank accounts that customers fund by transfer.",
    off: "Customers cannot create a dedicated bank account.",
  },
  paystack: {
    use: "Card and bank checkout for wallet funding.",
    off: "Customers cannot fund their wallet with Paystack.",
  },
  monnify: {
    use: "Wallet funding through Monnify.",
    off: "Customers cannot fund their wallet with Monnify.",
  },
  flutterwave: {
    use: "Wallet funding through Flutterwave.",
    off: "Customers cannot fund their wallet with Flutterwave.",
  },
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
    return <PageSkeleton rows={4} />;
  }

  if (loadError) {
    return (
      <LoadError
        title="Payment gateways could not load"
        message="Check your connection and try again."
        onRetry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  return (
    <div className="rise-group space-y-4">
      <AdminPageHeader description="Choose which gateways customers can use. API keys stay in the server environment." />

      <Notice tone={paymentMode === "simulate" ? "warning" : "info"}>
        {paymentMode === "simulate"
          ? "Payments are in simulate mode (PAYMENT_MODE). No real money is collected."
          : "Payments are live (PAYMENT_MODE). Changes apply to real customers."}
      </Notice>
      <Notice tone="danger">{error}</Notice>
      <Notice tone="success">{error ? null : msg}</Notice>

      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {gateways.map((g) => {
          const info = CONSEQUENCES[g.code];
          return (
            <li key={g.key} className="surface flex flex-col p-4 lg:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-ink">{g.name}</p>
                  <p className="mt-0.5 text-[13px] text-ink/60">{info?.use}</p>
                </div>
                <Switch
                  checked={g.enabled}
                  onChange={() => toggle(g)}
                  disabled={pending}
                  label={`${g.name} gateway`}
                  showState
                />
              </div>
              <p className="mt-3 rounded-control bg-well px-3 py-2 text-xs text-ink/72">
                {g.enabled ? "If switched off: " : "Off now. "}
                {info?.off ?? "Customers cannot use it."}
              </p>
              <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 border-t border-line pt-3 text-xs">
                <div className="flex gap-1.5">
                  <dt className="text-ink/60">API keys</dt>
                  <dd className={g.envConfigured ? "font-semibold text-success" : "font-semibold text-warning"}>
                    {g.envConfigured ? "Configured" : "Missing"}
                  </dd>
                </div>
                <div className="flex gap-1.5">
                  <dt className="text-ink/60">Mode</dt>
                  <dd className="font-semibold text-ink">{g.mode}</dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
