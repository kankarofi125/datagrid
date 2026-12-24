"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { DigitField } from "@/components/ui/DigitField";
import { Icon } from "@/components/ui/Icon";
import { AuthProgressRail } from "@/components/auth/AuthProgressRail";
import { Spinner } from "@/components/ui/Spinner";
import { usePendingAction } from "@/hooks/usePendingAction";
import { OTP_LENGTH } from "@/lib/auth/otp-constants";
import { cn } from "@/lib/cn";

function formatCountdown(totalSec: number) {
  const s = Math.max(0, totalSec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

type Props = {
  title?: string;
  description: string;
  destinationHint?: string | null;
  /** Called after code verified successfully */
  onVerified: () => void;
  onCancel?: () => void;
  /** Resend OTP */
  onResend: () => Promise<{
    ok: boolean;
    error?: string;
    expiresInSec?: number;
    destinationHint?: string;
  }>;
  /** Verify code */
  onVerify: (code: string) => Promise<{ ok: boolean; error?: string }>;
  initialExpiresInSec?: number;
  className?: string;
};

/**
 * Shared OTP entry step for security flows (PIN reset, email verify).
 * Countdown, resend, auto-friendly digit field.
 */
export function SecurityOtpStep({
  title = "Enter verification code",
  description,
  destinationHint,
  onVerified,
  onCancel,
  onResend,
  onVerify,
  initialExpiresInSec = 120,
  className,
}: Props) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState(
    () => Date.now() + initialExpiresInSec * 1000
  );
  const [remaining, setRemaining] = useState(initialExpiresInSec);
  const { pending, action, run } = usePendingAction<"verify" | "resend">();

  useEffect(() => {
    const tick = () => {
      setRemaining(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  function restartCountdown(sec?: number) {
    const s = typeof sec === "number" && sec > 0 ? sec : 120;
    setExpiresAt(Date.now() + s * 1000);
    setRemaining(s);
  }

  function submit() {
    if (code.length < OTP_LENGTH) return;
    run("verify", async () => {
      setError(null);
      setMessage(null);
      const result = await onVerify(code);
      if (!result.ok) {
        setError(result.error || "Incorrect code");
        setCode("");
        return;
      }
      onVerified();
    });
  }

  function resend() {
    run("resend", async () => {
      setError(null);
      setMessage(null);
      const result = await onResend();
      if (!result.ok) {
        setError(result.error || "Could not resend code");
        return;
      }
      setCode("");
      restartCountdown(result.expiresInSec);
      setMessage(
        result.destinationHint
          ? `New code sent to ${result.destinationHint}`
          : "New code sent"
      );
    });
  }

  const expired = remaining <= 0;
  const verifying = pending && action === "verify";
  const resending = pending && action === "resend";

  return (
    <div className={cn("space-y-4", className)}>
      <div>
        <p className="text-[15px] font-semibold text-ink">{title}</p>
        <p className="mt-1 text-[13px] leading-relaxed text-ink/65">{description}</p>
        {destinationHint && (
          <p className="num mt-2 flex items-start gap-1.5 text-[13px] font-medium text-ink">
            <Icon name="send" size={15} className="mt-0.5 text-steel" />
            <span className="min-w-0 break-all">Sent to {destinationHint}</span>
          </p>
        )}
      </div>

      <DigitField
        label="Verification code"
        length={OTP_LENGTH}
        value={code}
        onChange={setCode}
        autoFocus
        disabled={pending || expired}
        hint={
          expired
            ? "Code expired. Resend a new one."
            : `Expires in ${formatCountdown(remaining)}`
        }
        error={error || undefined}
        aria-label="Verification code"
      />

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          fullWidth
          loading={verifying}
          disabled={pending || code.length < OTP_LENGTH || expired}
          onClick={submit}
        >
          {verifying ? "Checking…" : expired ? "Code expired" : "Verify code"}
        </Button>
        <button
          type="button"
          aria-busy={resending || undefined}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-control text-center text-[13px] font-semibold text-brand hover:bg-well disabled:opacity-50"
          disabled={pending}
          onClick={resend}
        >
          {resending && <Spinner className="h-3 w-3" />}
          {resending ? "Sending…" : "Resend code"}
        </button>
        {onCancel && (
          <button
            type="button"
            className="min-h-11 rounded-control text-center text-[13px] font-semibold text-ink/65 hover:bg-well disabled:opacity-50"
            disabled={pending}
            onClick={onCancel}
          >
            Cancel
          </button>
        )}
      </div>

      {message && (
        <p className="flex items-start gap-1.5 text-[13px] text-success" role="status">
          <Icon name="check-circle" size={15} className="mt-0.5" />
          {message}
        </p>
      )}
    </div>
  );
}

/** Compact progress rail for multi-step security wizards */
export function SecurityStepRail({
  steps,
  activeIndex,
}: {
  steps: string[];
  activeIndex: number;
}) {
  return <AuthProgressRail steps={steps} activeIndex={activeIndex} />;
}
