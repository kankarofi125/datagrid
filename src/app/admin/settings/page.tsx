"use client";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { LoadError, Notice } from "@/components/admin/tables";
import { SettingsSkeleton } from "@/components/admin/ConfigSkeletons";
import { AdminPanel } from "@/components/admin/ui";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/cn";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string | number>>({});
  /** Last values known to be on the server, to tell whether anything is pending. */
  const [savedSettings, setSavedSettings] = useState<Record<string, string | number>>({});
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
        setSavedSettings((d.settings || {}) as Record<string, string | number>);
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
        // Only what was changed: an admin who may not touch the money settings can still
        // save the support number.
        body: JSON.stringify({
          settings: Object.fromEntries(
            Object.entries(settings).filter(([key, value]) => value !== savedSettings[key])
          ),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSavedSettings(settings);
        setMsg("Settings saved");
      }
      else setError(data.error || "Save failed");
    });
  }

  function field(key: string, label: string, hint: string, numeric = false, disabled = false) {
    return (
      <Input
        key={key}
        name={key}
        label={label}
        hint={hint}
        inputMode={numeric ? "numeric" : undefined}
        mono
        disabled={disabled}
        value={String(settings[key] ?? "")}
        onChange={(e) => {
          setMsg(null);
          setSettings((s) => ({
            ...s,
            [key]: e.target.value,
          }));
        }}
      />
    );
  }

  if (loading) {
    return <SettingsSkeleton />;
  }

  if (loadError) {
    return (
      <LoadError
        title="Settings could not load"
        message="Check your connection and try again."
        onRetry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  const dirty = Object.keys(settings).some(
    (key) => String(settings[key] ?? "") !== String(savedSettings[key] ?? "")
  );

  return (
    <div className="rise-group">
      <AdminPageHeader title="Platform settings" />
      <form
        className="space-y-gutter"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div className="bento items-start xl:grid-cols-12">
        <AdminPanel title="Referrals" className="self-stretch xl:col-span-8">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {field(
              "referral.signup_bonus_ngn",
              "Referral signup bonus (₦)",
              signupBonusEnabled ? "0 turns the bonus off." : "The signup bonus is disabled on this platform.",
              true,
              !signupBonusEnabled
            )}
            {field(
              "referral.purchase_pct_bps",
              "Referral commission (bps)",
              "50 means 0.5%. Never more than the order margin.",
              true
            )}
            {field("referral.window_months", "Referral window (months)", "How long a referral keeps earning.", true)}
          </div>
        </AdminPanel>

        <AdminPanel title="Agents" className="self-stretch xl:col-span-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-1">
            {field(
              "agent.volume_threshold_ngn",
              "Agent volume threshold (₦)",
              "Purchase volume needed to qualify as an agent.",
              true
            )}
          </div>
        </AdminPanel>

        <AdminPanel title="Support and business" className="xl:col-span-12">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {field("support.whatsapp", "Support WhatsApp", "Customers chat with this number. Left empty, the WhatsApp buttons are hidden.")}
            {field("brand.cac_rc", "CAC RC number", "Shown at the bottom of the public pages once it is set.")}
          </div>
        </AdminPanel>

        </div>

        <Notice tone="danger">{error}</Notice>

        <div
          className={cn(
            "flex items-center justify-between gap-3 p-3 pl-4",
            dirty ? "on-forest forest-card" : "surface",
            // Stays on screen while pending, and afterwards so "saved" is seen.
            (dirty || msg) &&
              "sticky bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom,0px))] z-20 shadow-lift! lg:bottom-gutter"
          )}
        >
          <p
            role="status"
            className={cn(
              "text-[13px]",
              dirty ? "font-bold text-ink" : msg ? "font-semibold text-success" : "text-ink/65"
            )}
          >
            {dirty ? "You have unsaved changes" : msg || "No pending changes"}
          </p>
          <Button type="submit" variant={dirty ? "primary" : "soft"} disabled={pending}>
            {pending ? "Saving…" : "Save settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
