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
  const [signupBonusEnabled, setSignupBonusEnabled] = useState(false);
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
      .then((d) => {
        setSettings((d.settings || {}) as Record<string, string | number>);
        setSignupBonusEnabled(Boolean(d.flags?.referralSignupBonusEnabled));
      })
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
            ...(signupBonusEnabled
              ? {
                  "referral.signup_bonus_ngn": Number(
                    settings["referral.signup_bonus_ngn"] ?? 0
                  ),
                }
              : {}),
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

  function field(key: string, label: string, numeric = false, disabled = false) {
    return (
      <Input
        key={key}
        label={label}
        fieldSize="sm"
        inputMode={numeric ? "numeric" : undefined}
        mono
        disabled={disabled}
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
    return <SkeletonPage variant="adminForm" />;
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
    <div className="space-y-4 lg:space-y-5">
      <AdminSubTabs tabs={GOVERNANCE_TABS} ariaLabel="Settings and audit sections" />
      <AdminPageHeader description="Referral economics, agent qualification thresholds, and brand metadata." />
      <Card className="w-full max-w-4xl p-4 sm:p-5 lg:p-6">
        <form
          className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          {field(
            "referral.signup_bonus_ngn",
            signupBonusEnabled
              ? "Referral signup bonus (₦, 0 = disabled)"
              : "Referral signup bonus (disabled)",
            true,
            !signupBonusEnabled
          )}
          {field("referral.purchase_pct_bps", "Referral commission (bps, 50 = 0.5%, margin-capped)", true)}
          {field("referral.window_months", "Referral window (months)", true)}
          {field("agent.volume_threshold_ngn", "Agent volume threshold (₦)", true)}
          {field("support.whatsapp", "Support WhatsApp (234…)")}
          {field("brand.cac_rc", "CAC RC")}
          <div className="flex flex-col-reverse gap-2.5 border-t border-line/70 pt-3 sm:flex-row sm:items-center sm:justify-between md:col-span-2">
            <div className="min-h-5">
              {error && <p className="text-xs font-medium text-danger sm:text-sm" role="alert">{error}</p>}
              {msg && <p className="text-xs font-medium text-green sm:text-sm" role="status">{msg}</p>}
            </div>
            <Button
              type="submit"
              size="sm"
              className="h-10 w-full rounded-xl px-6 sm:w-auto sm:min-w-36"
              disabled={pending}
            >
              {pending ? "Saving…" : "Save settings"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
