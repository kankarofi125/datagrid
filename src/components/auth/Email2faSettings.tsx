"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { PinField } from "@/components/auth/PinField";
import { readPinProblem, type PinProblem } from "@/lib/pin-feedback";
import { usePendingAction } from "@/hooks/usePendingAction";
import { Icon } from "@/components/ui/Icon";
import { SettingLine, Switch } from "@/components/settings/SettingsUI";

/**
 * Login email 2FA (stored as User.totpEnabled).
 * Disabling requires transaction PIN step-up.
 */
export function Email2faSettings({
  enabled: initial,
  email: emailProp,
}: {
  enabled: boolean;
  email: string | null;
}) {
  const router = useRouter();
  const [enabledOverride, setEnabledOverride] = useState<boolean | null>(null);
  const [emailOverride, setEmailOverride] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pinProblem, setPinProblem] = useState<PinProblem | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { pending, run } = usePendingAction<"enable" | "disable">();
  const [confirmOff, setConfirmOff] = useState(false);
  const [pin, setPin] = useState("");

  const enabled = enabledOverride ?? initial;
  const email = emailOverride ?? emailProp;
  const hasEmail = Boolean(email?.includes("@"));

  function set2fa(next: boolean, pinOverride?: string) {
    run(next ? "enable" : "disable", async () => {
      setError(null);
      setMessage(null);

      if (next) {
        const check = await fetch("/api/auth/2fa", { method: "GET" })
          .then((r) => r.json())
          .catch(() => ({}));
        if (check.email) setEmailOverride(check.email);
        if (!check.email && !hasEmail) {
          setError(
            "Add and verify an email under Personal details first, then enable 2FA."
          );
          return;
        }
      }

      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: next,
          ...(next ? {} : { pin: pinOverride || pin }),
        }),
      });
      const data = await res.json().catch(() => ({}));
      const problem = res.ok ? null : readPinProblem(data);
      setPinProblem(problem);
      if (problem) return;
      if (!res.ok) {
        setError(data.error || "Could not update 2FA.");
        if (data.code === "PIN_REQUIRED") setConfirmOff(true);
        return;
      }
      setEnabledOverride(Boolean(data.enabled));
      if (data.email) setEmailOverride(data.email);
      setConfirmOff(false);
      setPin("");
      setMessage(
        data.enabled
          ? "Email 2FA is on. You’ll get a code by email each time you sign in."
          : "Email 2FA is off. PIN alone is enough to sign in."
      );
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <SettingLine
        icon="mail"
        title="Email two-factor (2FA)"
        description={
          <>
            After your PIN or Google sign-in, we email a one-time code to{" "}
            {hasEmail ? (
              <span className="num break-words font-semibold text-ink">{email}</span>
            ) : (
              <span className="text-danger">no email on file</span>
            )}
            .
          </>
        }
        trailing={
          <Switch
            checked={enabled}
            label="Email two-factor sign-in"
            busy={pending}
            disabled={pending || (!hasEmail && !enabled)}
            onClick={() => {
              if (enabled) {
                setConfirmOff(true);
                setError(null);
              } else {
                set2fa(true);
              }
            }}
          />
        }
      />

      {confirmOff && enabled && (
        <div className="space-y-3 rounded-control bg-well p-4">
          <p className="text-[13px] leading-relaxed text-ink/72">
            Enter your 4-digit transaction PIN to turn off email 2FA.
          </p>
          <PinField
            label="PIN"
            value={pin}
            onChange={setPin}
            problem={pinProblem}
            onResetDone={() => setPinProblem(null)}
            autoFocus
            className="max-w-sm"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              loading={pending}
              disabled={pending || pin.length < 4}
              onClick={() => set2fa(false, pin)}
            >
              {pending ? "Working…" : "Turn off 2FA"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setConfirmOff(false);
                setPin("");
                setError(null);
                setPinProblem(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {!hasEmail && (
        <p className="flex items-start gap-1.5 text-[13px] text-warning">
          <Icon name="info" size={15} className="mt-0.5 shrink-0" />
          Verify an email under Personal details, then turn on 2FA.
        </p>
      )}
      {error && (
        <p className="flex items-start gap-1.5 text-[13px] font-medium text-danger" role="alert">
          <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}
      {message && (
        <p className="flex items-start gap-1.5 text-[13px] font-medium text-success" role="status">
          <Icon name="check-circle" size={15} className="mt-0.5 shrink-0" />
          {message}
        </p>
      )}
    </div>
  );
}
