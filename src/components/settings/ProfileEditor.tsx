"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/settings/SettingsUI";
import { PinField } from "@/components/auth/PinField";
import { readPinProblem, type PinProblem } from "@/lib/pin-feedback";
import { usePendingAction } from "@/hooks/usePendingAction";
import {
  SecurityOtpStep,
  SecurityStepRail,
} from "@/components/auth/SecurityOtpStep";

type EmailStep = "idle" | "otp" | "done";

export function ProfileEditor({
  initialName,
  initialEmail,
  /** Lighter chrome when rendered inside a mobile bottom sheet */
  embedded = false,
}: {
  initialName: string;
  initialEmail: string;
  embedded?: boolean;
}) {
  const router = useRouter();
  const [savedNameOverride, setSavedNameOverride] = useState<string | null>(null);
  const [savedEmailOverride, setSavedEmailOverride] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [emailPin, setEmailPin] = useState("");
  // Desktop and mobile copies can be mounted together, so ids must be unique.
  const idBase = useId();
  const [emailTouched, setEmailTouched] = useState(false);

  const savedName = savedNameOverride ?? initialName;
  const savedEmail = savedEmailOverride ?? initialEmail;
  const name = nameDraft ?? savedName;
  const email = emailDraft ?? savedEmail;

  const [emailStep, setEmailStep] = useState<EmailStep>("idle");
  const [destinationHint, setDestinationHint] = useState<string | null>(null);
  const [expiresInSec, setExpiresInSec] = useState(120);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pinProblem, setPinProblem] = useState<PinProblem | null>(null);
  const { pending, action, run } = usePendingAction<"name" | "email">();

  const nameChanged = name.trim() !== savedName;
  const emailChanged =
    email.trim().toLowerCase() !== (savedEmail || "").toLowerCase();
  const emailLooksValid =
    !email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const needsEmailPin = Boolean(savedEmail) && emailChanged;

  function saveNameOnly() {
    run("name", async () => {
      setMessage(null);
      setError(null);
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not update your name.");
        return;
      }
      setSavedNameOverride(name.trim());
      setNameDraft(null);
      setMessage("Name updated.");
      router.refresh();
    });
  }

  function startEmailVerify() {
    run("email", async () => {
      setMessage(null);
      setError(null);
      if (needsEmailPin && emailPin.length < 4) {
        setError("Enter your 4-digit transaction PIN to continue.");
        return;
      }
      if (!email.trim()) {
        const response = await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "", pin: emailPin }),
        });
        const data = await response.json().catch(() => ({}));
        const problem = response.ok ? null : readPinProblem(data);
        setPinProblem(problem);
        if (problem) return;
        if (!response.ok) {
          setError(data.error || "Could not remove email.");
          return;
        }
        setSavedEmailOverride("");
        setEmailDraft(null);
        setEmailPin("");
        setMessage("Email removed. Email 2FA was turned off if it was on.");
        router.refresh();
        return;
      }
      if (!emailLooksValid) {
        setError("Enter a valid email address.");
        return;
      }

      const res = await fetch("/api/security/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "email_change",
          email: email.trim().toLowerCase(),
          ...(needsEmailPin ? { pin: emailPin } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      const problem = res.ok ? null : readPinProblem(data);
      setPinProblem(problem);
      if (problem) return;
      if (!res.ok) {
        setError(data.error || "Could not send verification code");
        return;
      }
      setEmailPin("");
      setDestinationHint(data.destinationHint || null);
      setExpiresInSec(data.expiresInSec || 120);
      setEmailStep("otp");
    });
  }

  async function resendEmailOtp() {
    const res = await fetch("/api/security/otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        purpose: "email_change",
        email: email.trim().toLowerCase(),
        resend: true,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false as const, error: data.error || "Could not resend" };
    }
    if (data.destinationHint) setDestinationHint(data.destinationHint);
    return {
      ok: true as const,
      expiresInSec: data.expiresInSec as number | undefined,
      destinationHint: data.destinationHint as string | undefined,
    };
  }

  /**
   * Verify OTP — server also persists the email (atomic).
   * Returns success only when saved (or verified for legacy retry).
   */
  async function verifyEmailOtp(code: string) {
    const res = await fetch("/api/security/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose: "email_change", code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (data.code === "SAVE_FAILED" && data.targetEmail) {
        const patch = await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: data.targetEmail }),
        });
        const patchData = await patch.json().catch(() => ({}));
        if (patch.ok) {
          const saved = String(patchData.user?.email || data.targetEmail);
          setSavedEmailOverride(saved);
          setEmailDraft(null);
          setEmailStep("done");
          setMessage("Email verified and saved. You can enable email 2FA now.");
          router.refresh();
          window.setTimeout(() => setEmailStep("idle"), 2000);
          return { ok: true as const };
        }
      }
      return { ok: false as const, error: data.error || "Incorrect code" };
    }

    if (data.saved && data.email) {
      const saved = String(data.email).toLowerCase();
      setSavedEmailOverride(saved);
      setEmailDraft(null);
      setEmailStep("done");
      setMessage(
        data.message ||
          "Email verified and saved. You can enable email 2FA now."
      );
      router.refresh();
      window.setTimeout(() => setEmailStep("idle"), 2500);
      return { ok: true as const };
    }

    const patch = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    });
    const patchData = await patch.json().catch(() => ({}));
    if (!patch.ok) {
      return {
        ok: false as const,
        error: patchData.error || "Could not save email after verification",
      };
    }
    const saved = String(patchData.user?.email || email).toLowerCase();
    setSavedEmailOverride(saved);
    setEmailDraft(null);
    setEmailStep("done");
    setMessage("Email verified and saved. You can enable email 2FA now.");
    router.refresh();
    window.setTimeout(() => setEmailStep("idle"), 2500);
    return { ok: true as const };
  }

  return (
    <div className={embedded ? undefined : "surface p-5 lg:p-6"}>
      <div className="space-y-5">
        <div className="space-y-3">
          <Input
            id={`${idBase}-name`}
            name="name"
            label="Full name"
            autoComplete="name"
            value={name}
            maxLength={70}
            placeholder="Add your full name"
            onChange={(event) => setNameDraft(event.target.value)}
            disabled={emailStep === "otp"}
          />
          <Button
            type="button"
            variant="ghost"
            loading={pending && action === "name"}
            disabled={!nameChanged || pending || emailStep === "otp"}
            onClick={saveNameOnly}
          >
            {pending && action === "name" ? "Saving…" : "Save name"}
          </Button>
        </div>

        <div className="border-t border-line pt-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-ink">Email address</p>
              <p className="mt-1 text-xs leading-relaxed text-ink/65">
                Used for receipts, recovery, and login 2FA. Adding or changing
                it requires a code sent to that inbox.
              </p>
            </div>
            {savedEmail && emailStep === "idle" && (
              <Pill tone="success">On file</Pill>
            )}
          </div>

          {emailStep === "otp" && (
            <div className="mb-4">
              <SecurityStepRail
                steps={["Email", "Verify", "Saved"]}
                activeIndex={1}
              />
            </div>
          )}

          {emailStep !== "otp" ? (
            <div className="space-y-3">
              <Input
                id={`${idBase}-email`}
                name="email"
                type="email"
                label="Email"
                autoComplete="email"
                value={email}
                maxLength={120}
                placeholder="you@example.com"
                hint={
                  savedEmail
                    ? `Saved on account: ${savedEmail}`
                    : "No email on file yet. Verify one to save it."
                }
                error={
                  emailTouched && !emailLooksValid
                    ? "Enter a valid email address."
                    : undefined
                }
                onBlur={() => setEmailTouched(true)}
                onChange={(event) => setEmailDraft(event.target.value)}
              />
              {needsEmailPin && (
                <div className="space-y-1.5 rounded-control bg-well p-4">
                  <p className="text-xs leading-relaxed text-ink/65">
                    Enter your 4-digit transaction PIN to{" "}
                    {!email.trim() ? "remove" : "replace"} your saved email.
                  </p>
                  <PinField
                    label="Transaction PIN"
                    value={emailPin}
                    onChange={setEmailPin}
                    problem={pinProblem}
                    onResetDone={() => setPinProblem(null)}
                  />
                </div>
              )}
              <Button
                type="button"
                fullWidth
                loading={pending && action === "email"}
                disabled={
                  !emailChanged ||
                  pending ||
                  !emailLooksValid ||
                  (needsEmailPin && emailPin.length < 4)
                }
                onClick={startEmailVerify}
              >
                {pending && action === "email"
                  ? "Working…"
                  : !email.trim() && savedEmail
                    ? "Remove email"
                    : savedEmail
                      ? "Verify & update email"
                      : "Verify & add email"}
              </Button>
            </div>
          ) : (
            <SecurityOtpStep
              title="Confirm your email"
              description="We emailed a 6-digit code. Enter it to save this address on your account."
              destinationHint={destinationHint}
              initialExpiresInSec={expiresInSec}
              onVerified={() => {
                // Save already happened inside verifyEmailOtp when ok.
              }}
              onCancel={() => {
                setEmailStep("idle");
                setError(null);
              }}
              onResend={resendEmailOtp}
              onVerify={verifyEmailOtp}
            />
          )}
        </div>

        {error && (
          <p className="rise flex items-start gap-1.5 text-[13px] font-medium text-danger [--i:0]" role="alert">
            <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
            {error}
          </p>
        )}
        {message && (
          <p className="rise flex items-start gap-1.5 text-[13px] font-medium text-success [--i:0]" role="status">
            <Icon name="check-circle" size={15} className="mt-0.5 shrink-0" />
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
