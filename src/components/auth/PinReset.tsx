"use client";

import { useEffect, useRef, useState } from "react";
import { PinPad } from "@/components/buy/PinPad";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { usePendingAction } from "@/hooks/usePendingAction";
import { forgetLock } from "@/hooks/usePinRefusal";
import { SecurityOtpStep, SecurityStepRail } from "@/components/auth/SecurityOtpStep";

type Step = "send" | "otp" | "new" | "confirm";
type Sent = { hint: string | null; expiresAt: number };

/*
 * The code on its way, and the last one sent. Both live outside the component: a re-mount
 * (React runs effects twice in development, a customer can cancel and tap again) then
 * waits for the same request, or goes back to the same code, instead of sending another.
 */
let sending: Promise<Sent | string> | null = null;
let lastSent: Sent | null = null;
/** Only one reset may be open: its PIN pad listens to the whole keyboard. */
let closeOpenReset: (() => void) | null = null;

async function requestCode(resend?: boolean): Promise<Sent | string> {
  try {
    const res = await fetch("/api/security/otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose: "pin_change", ...(resend ? { resend: true } : {}) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return String(data.error || "Could not send verification code");
    lastSent = {
      hint: data.destinationHint || null,
      expiresAt: Date.now() + (data.expiresInSec || 120) * 1000,
    };
    return lastSent;
  } catch {
    return "Could not send the code. Check your connection.";
  }
}

function sendCode(): Promise<Sent | string> {
  if (!sending && lastSent && lastSent.expiresAt > Date.now()) return Promise.resolve(lastSent);
  sending ??= requestCode().finally(() => {
    sending = null;
  });
  return sending;
}

const secondsUntil = (at: number) => Math.max(1, Math.ceil((at - Date.now()) / 1000));

/**
 * Code to the phone, new PIN, the same again, saved. With no PIN yet there is no code.
 * What happens after saving belongs to the caller.
 */
export function PinReset({
  hasPin,
  onDone,
  onCancel,
}: {
  hasPin: boolean;
  /** `changed` is false when this created the first PIN. */
  onDone: (changed: boolean) => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<Step>(hasPin ? "send" : "new");
  const [code, setCode] = useState<{ hint: string | null; seconds: number } | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = usePendingAction<"save">();
  const rootRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(onCancel);

  useEffect(() => {
    cancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    const close = () => cancelRef.current();
    closeOpenReset?.();
    closeOpenReset = close;
    return () => {
      if (closeOpenReset === close) closeOpenReset = null;
    };
  }, []);

  // Each step has its own height: keep it on screen, above all inside a sheet on a small phone.
  useEffect(() => {
    rootRef.current?.scrollIntoView({ block: "nearest" });
  }, [step]);

  useEffect(() => {
    if (step !== "send" || sendError) return;
    let live = true;
    void sendCode().then((sent) => {
      if (!live) return;
      if (typeof sent === "string") {
        setSendError(sent);
        return;
      }
      setCode({ hint: sent.hint, seconds: secondsUntil(sent.expiresAt) });
      setStep("otp");
    });
    return () => {
      live = false;
    };
  }, [step, sendError]);

  async function resendCode() {
    const sent = await requestCode(true);
    if (typeof sent === "string") return { ok: false as const, error: sent };
    setNotice(null);
    return {
      ok: true as const,
      expiresInSec: secondsUntil(sent.expiresAt),
      destinationHint: sent.hint ?? undefined,
    };
  }

  async function verifyCode(entered: string) {
    const res = await fetch("/api/security/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose: "pin_change", code: entered }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false as const, error: data.error || "Incorrect code" };
    lastSent = null;
    return { ok: true as const };
  }

  function startOver(message: string | null) {
    setPin("");
    setConfirm("");
    setError(message);
    setStep("new");
  }

  function save(again: string) {
    if (again.length < 4) return;
    if (again !== pin) {
      startOver("PINs do not match. Choose your new PIN again.");
      return;
    }
    run("save", async () => {
      setError(null);
      let ok = false;
      let data: { error?: string; code?: string; changed?: boolean } = {};
      try {
        const res = await fetch("/api/auth/pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin }),
        });
        ok = res.ok;
        data = await res.json().catch(() => ({}));
      } catch {
        data = { error: "Could not save your PIN. Check your connection." };
      }
      if (ok) {
        forgetLock();
        onDone(Boolean(data.changed));
        return;
      }
      if (data.code === "OTP_REQUIRED") {
        lastSent = null;
        startOver(null);
        setNotice("That code is too old to use now, so we are sending a new one.");
        setStep("send");
        return;
      }
      setConfirm("");
      setError(data.error || "Could not save PIN");
    });
  }

  const steps = hasPin ? ["Verify", "New PIN", "Confirm"] : ["Create", "Confirm"];
  const at = step === "confirm" ? steps.length - 1 : step === "new" && hasPin ? 1 : 0;

  return (
    <div ref={rootRef} className="scroll-mb-24 scroll-mt-4 space-y-4 lg:scroll-mb-4">
      <SecurityStepRail steps={steps} activeIndex={at} />

      {notice && (step === "send" || step === "otp") && (
        <p className="flex items-start gap-2 rounded-control bg-warning-soft px-3.5 py-3 text-[13px] font-medium text-warning" role="status">
          <Icon name="info" size={16} className="mt-0.5 shrink-0" />
          {notice}
        </p>
      )}

      {step === "send" && (
        <div className="mx-auto flex max-w-xs flex-col items-center gap-3 text-center">
          {sendError ? (
            <>
              <span className="grid size-12 place-items-center rounded-[16px] bg-danger-soft text-danger">
                <Icon name="alert" size={22} />
              </span>
              <p className="text-sm font-medium text-ink" role="alert">
                {sendError}
              </p>
              <Button variant="secondary" fullWidth onClick={() => setSendError(null)}>
                Try again
              </Button>
            </>
          ) : (
            <div className="flex flex-col items-center gap-3 py-3" role="status">
              <span className="grid size-12 place-items-center rounded-[16px] bg-well text-ink">
                <Spinner className="size-5" />
              </span>
              <p className="text-sm font-semibold text-ink">Sending code</p>
              <p className="-mt-2 text-[13px] text-ink/65">A 6-digit code is on its way to your phone.</p>
            </div>
          )}
          <Button variant="soft" fullWidth onClick={onCancel}>
            Cancel
          </Button>
        </div>
      )}

      {step === "otp" && code && (
        <div className="rise max-w-sm">
          <SecurityOtpStep
            title="Verify it’s you"
            description="We sent a 6-digit code to your WhatsApp (SMS if WhatsApp fails). Enter it to change your PIN."
            destinationHint={code.hint}
            initialExpiresInSec={code.seconds}
            onVerified={() => {
              setNotice(null);
              startOver(null);
            }}
            onCancel={onCancel}
            onResend={resendCode}
            onVerify={verifyCode}
          />
        </div>
      )}

      {step === "new" && (
        <div key="new" className="rise mx-auto max-w-xs space-y-3">
          <p className="text-center text-sm font-semibold text-ink">
            {hasPin ? "Choose a new PIN" : "Create your PIN"}
          </p>
          <PinPad
            value={pin}
            onChange={(next) => {
              setPin(next);
              if (next) setError(null);
            }}
            onComplete={() => setStep("confirm")}
            message={error}
          />
          <Button fullWidth disabled={pin.length < 4} onClick={() => setStep("confirm")}>
            Continue
          </Button>
          <Button variant="soft" fullWidth onClick={onCancel}>
            Cancel
          </Button>
        </div>
      )}

      {step === "confirm" && (
        <div key="confirm" className="rise mx-auto max-w-xs space-y-3">
          <p className="text-center text-sm font-semibold text-ink">Enter it again to confirm</p>
          <PinPad
            value={confirm}
            onChange={(next) => {
              setConfirm(next);
              if (next) setError(null);
            }}
            onComplete={save}
            disabled={pending}
            message={error}
          />
          <Button fullWidth loading={pending} disabled={confirm.length < 4 || pending} onClick={() => save(confirm)}>
            {pending ? "Saving…" : "Save PIN"}
          </Button>
          <Button variant="soft" fullWidth disabled={pending} onClick={() => startOver(null)}>
            Back
          </Button>
        </div>
      )}
    </div>
  );
}
