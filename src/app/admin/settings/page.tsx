"use client";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { LoadError, Notice, PageSkeleton } from "@/components/admin/tables";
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
    return <PageSkeleton rows={6} />;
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
    <div className="rise-group space-y-4">
      <AdminPageHeader description="Referral rewards, agent qualification and business details." />
      <form
        className="max-w-4xl space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <AdminPanel title="Referrals" description="What customers earn for bringing others.">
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

        <AdminPanel title="Agents">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {field(
              "agent.volume_threshold_ngn",
              "Agent volume threshold (₦)",
              "Purchase volume needed to qualify as an agent.",
              true
            )}
          </div>
        </AdminPanel>

        <AdminPanel title="Support and business">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {field("support.whatsapp", "Support WhatsApp", "Customers chat with this number. Left empty, the WhatsApp buttons are hidden.")}
            {field("brand.cac_rc", "CAC RC number", "Shown at the bottom of the public pages once it is set.")}
          </div>
        </AdminPanel>

        <Notice tone="danger">{error}</Notice>

        <div
          className={cn(
            "surface flex items-center justify-between gap-3 p-3",
            // Stays on screen while pending, and afterwards so "saved" is seen.
            (dirty || msg) &&
              "sticky bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom,0px)+0.75rem)] z-20 shadow-lift! lg:bottom-4",
            dirty && "border-warning!"
          )}
        >
          <p
            role="status"
            className={cn(
              "text-[13px]",
              dirty ? "font-semibold text-warning" : msg ? "font-semibold text-success" : "text-ink/60"
            )}
          >
            {dirty ? "You have unsaved changes" : msg || "No pending changes"}
          </p>
          <Button type="submit" variant={dirty ? "primary" : "ghost"} disabled={pending}>
            {pending ? "Saving…" : "Save settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
