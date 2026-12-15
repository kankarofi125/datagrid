"use client";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, GOVERNANCE_TABS } from "@/components/admin/AdminSubTabs";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string | number>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();

  const load = useCallback(() => {
    setLoadError(false);
    fetch("/api/admin/settings")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setSettings((d.settings || {}) as Record<string, string | number>))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => load());
    return () => cancelAnimationFrame(frame);
  }, [load]);

  function save() {
    start(async () => {
      setMsg(null);
      setError(null);
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: {
            "referral.signup_bonus_ngn": Number(settings["referral.signup_bonus_ngn"] ?? 0),
            "referral.purchase_pct_bps": Number(settings["referral.purchase_pct_bps"] ?? 0),
            "referral.window_months": Number(settings["referral.window_months"] ?? 12),
            "agent.volume_threshold_ngn": Number(
              settings["agent.volume_threshold_ngn"] ?? 500000
            ),
            "support.whatsapp": String(settings["support.whatsapp"] || ""),
            "brand.cac_rc": String(settings["brand.cac_rc"] || ""),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setMsg("Settings saved");
      else setError(data.error || "Save failed");
    });
  }

  function field(key: string, label: string) {
    return (
      <Input
        key={key}
        label={label}
        mono
        value={String(settings[key] ?? "")}
        onChange={(e) =>
          setSettings((s) => ({
            ...s,
            [key]: e.target.value,
          }))
        }
      />
    );
  }

  if (loading) {
    return <SkeletonPage variant="form" />;
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Settings could not load"
        message="Unable to load platform settings. Please retry."
        onRetry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={GOVERNANCE_TABS} ariaLabel="Settings and audit sections" />
      <AdminPageHeader description="Referral economics, agent qualification thresholds, and brand metadata." />
      <Card className="max-w-md p-5">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          {field("referral.signup_bonus_ngn", "Referral signup bonus (₦)")}
          {field("referral.purchase_pct_bps", "Purchase commission (bps, 50 = 0.5%)")}
          {field("referral.window_months", "Referral window (months)")}
          {field("agent.volume_threshold_ngn", "Agent volume threshold (₦)")}
          {field("support.whatsapp", "WhatsApp (234…)")}
          {field("brand.cac_rc", "CAC RC")}
          <Button type="submit" fullWidth disabled={pending}>
            Save
          </Button>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          {msg && <p className="text-sm text-green" role="status">{msg}</p>}
        </form>
      </Card>
    </div>
  );
}
