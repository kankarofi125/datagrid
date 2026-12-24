"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { AUTH_CTA, AuthCodeActions, PinCaption } from "@/components/auth/AuthCodeActions";
import { AuthCodeField } from "@/components/auth/AuthCodeField";
import { AuthField } from "@/components/auth/AuthField";
import {
  AuthLegalFooter,
  AuthNotice,
  AuthShell,
} from "@/components/auth/AuthShell";
import {
  AuthOrDivider,
  GoogleAuthButton,
} from "@/components/auth/GoogleAuthButton";
import { AuthStepTransition } from "@/components/auth/AuthStepTransition";
import { AuthPageSkeleton } from "@/components/auth/AuthPageSkeleton";
import { leaveForApp, warmUpApp } from "@/components/auth/leaveForApp";
import {
  codeStepCopy,
  OFFLINE_ERROR,
  useCodeCheck,
} from "@/components/auth/useCodeCheck";
import {
  formatPhoneDisplay,
  sanitizeNgPhoneInput,
  toLocalPhone,
} from "@/lib/phone";
import { OTP_LENGTH, OTP_TTL_SECONDS } from "@/lib/auth/otp-constants";
import { closeTouchKeyboard } from "@/lib/touch-keyboard";

const DEFAULT_OTP_TTL_SEC = OTP_TTL_SECONDS;

type Step =
  | "details"
  | "phone-otp"
  | "email-otp"
  | "pin-setup"
  | "pin-confirm";

type Busy =
  | null
  | "start"
  | "verifyPhone"
  | "verifyEmail"
  | "resend"
  | "savePin";

function stepCopy(step: Step) {
  switch (step) {
    case "details":
      return {
        h: "Create your account",
        d: "We verify your phone and email before opening your wallet.",
      };
    case "phone-otp":
      return {
        h: "Check your phone",
        d: "Enter the 6-digit code we sent to WhatsApp (SMS if WhatsApp fails).",
      };
    case "email-otp":
      return {
        h: "Check your email",
        d: "Enter the 6-digit code we emailed. You can use this email to sign in.",
      };
    case "pin-setup":
      return {
        h: "Create a PIN",
        d: "Choose a 4-digit PIN for sign-ins and purchases.",
      };
    case "pin-confirm":
      return { h: "Confirm your PIN", d: "Enter the same PIN once more." };
  }
}

function railIndex(step: Step) {
  switch (step) {
    case "details":
      return 0;
    case "phone-otp":
      return 1;
    case "email-otp":
      return 2;
    default:
      return 3;
  }
}

export default function SignupPage() {
  return (
    <Suspense fallback={<AuthPageSkeleton variant="signup" />}>
      <SignupForm />
    </Suspense>
  );
}

function SignupForm() {
  const params = useSearchParams();
  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState(params.get("name") || "");
  const [email, setEmail] = useState(params.get("email") || "");
  const [phone, setPhone] = useState(() =>
    sanitizeNgPhoneInput(params.get("phone") || "")
  );
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [emailHint, setEmailHint] = useState<string | null>(null);
  /** The verification email never left: offer a retry, not a code box. */
  const [emailSendFailed, setEmailSendFailed] = useState(false);
  const [channelHint, setChannelHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);
  const [otpRemainingSec, setOtpRemainingSec] = useState(0);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState<Busy>(null);
  const [navigating, setNavigating] = useState(false);
  const busyRef = useRef<Busy>(null);
  const check = useCodeCheck();

  const local = toLocalPhone(phone);
  const referral = params.get("ref") || undefined;
  const googlePrefill = params.get("google") === "1";
  const emailUnsent = step === "email-otp" && emailSendFailed;
  const copy = useMemo(
    () =>
      emailUnsent
        ? {
            h: "Email not sent",
            d: "Your phone is verified. Send the email code again to continue.",
          }
        : stepCopy(step),
    [step, emailUnsent]
  );
  const anyBusy = busy !== null || navigating;
  const googleHref = `/api/auth/google/start${
    referral ? `?ref=${encodeURIComponent(referral)}` : ""
  }`;

  async function runBusy(action: Busy, fn: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = action;
    setBusy(action);
    setError(null);
    try {
      await fn();
    } finally {
      busyRef.current = null;
      setBusy(null);
    }
  }

  function startOtpCountdown(expiresInSec?: number) {
    const sec =
      typeof expiresInSec === "number" && expiresInSec > 0
        ? expiresInSec
        : DEFAULT_OTP_TTL_SEC;
    setOtpExpiresAt(Date.now() + sec * 1000);
    setOtpRemainingSec(sec);
  }

  useEffect(() => {
    if (step !== "details") warmUpApp();
  }, [step]);

  useEffect(() => {
    if (!otpExpiresAt) return;
    const tick = () => {
      setOtpRemainingSec(
        Math.max(0, Math.ceil((otpExpiresAt - Date.now()) / 1000))
      );
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [otpExpiresAt]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(
      () => setCooldown((c) => Math.max(0, c - 1)),
      1000
    );
    return () => window.clearInterval(id);
  }, [cooldown]);

  // Resume mid-signup if session still has pendingSignup.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/auth/signup/start");
      const data = await res.json().catch(() => ({}));
      if (cancelled || !data.ok || !data.pending) return;
      const p = data.pending;
      setEmailHint(p.emailHint || null);
      if (p.phoneLocal) {
        setPhone(String(p.phoneLocal).replace(/\D/g, "").slice(0, 11));
      }
      if (p.phoneVerified && p.emailVerified) {
        setStep("pin-setup");
      } else if (p.phoneVerified) {
        setStep("email-otp");
        startOtpCountdown();
      } else {
        setStep("phone-otp");
        startOtpCountdown();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function startSignup() {
    const n = name.trim();
    if (n.length < 2) {
      setError("Enter your full name");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address");
      return;
    }
    if (!local) {
      setError("Enter a valid 11-digit Nigerian number");
      return;
    }

    // On a phone the envelope folds next: give it the whole screen.
    const screenClear = closeTouchKeyboard();
    void runBusy("start", async () => {
      const res = await fetch("/api/auth/signup/start", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: n,
          email: email.trim(),
          phone,
          referral,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not start signup");
        if (data.cooldownSec) setCooldown(data.cooldownSec);
        return;
      }
      await screenClear;
      setEmailHint(data.emailHint || null);
      setChannelHint(data.channelHint || null);
      setCode("");
      startOtpCountdown(data.expiresInSec);
      if (data.emailAlreadyVerified && data.step === "phone-otp") {
        // still need phone first; email skip happens after phone
      }
      setStep("phone-otp");
    });
  }

  function verifyPhone(codeValue: string) {
    void runBusy("verifyPhone", async () => {
      const res = await check.check(() =>
        fetch("/api/auth/signup/verify-phone", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: codeValue }),
        })
      );
      if (!res) {
        setError(OFFLINE_ERROR);
        check.reject();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Incorrect code");
        const emailUnsentNow = data.phoneVerified || data.code === "EMAIL_OTP_FAILED";
        if (data.code === "SIGNUP_EXPIRED" || emailUnsentNow) check.reset();
        else check.reject();
        if (data.code === "SIGNUP_EXPIRED") {
          setCode("");
          setStep("details");
        }
        // Phone may already be verified while email send failed — let them resend.
        if (emailUnsentNow) {
          setCode("");
          setEmailSendFailed(true);
          setOtpExpiresAt(null);
          setOtpRemainingSec(0);
          setStep("email-otp");
        }
        return;
      }
      setEmailHint(data.emailHint || emailHint);
      if (data.step === "create" || data.emailSkipped) {
        // Finish account creation (email already verified via Google)
        await finishSignup(codeValue);
        return;
      }
      await check.confirm();
      check.reset();
      setCode("");
      setEmailSendFailed(false);
      startOtpCountdown(data.expiresInSec);
      setStep("email-otp");
    });
  }

  async function finishSignup(emailCode: string) {
    const res = await check.check(() =>
      fetch("/api/auth/signup/verify-email", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: emailCode }),
      })
    );
    if (!res) {
      setError(OFFLINE_ERROR);
      check.reject();
      return false;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not finish signup");
      if (data.code === "SIGNUP_EXPIRED" || data.code === "PHONE_REQUIRED") {
        check.reset();
        setCode("");
        setStep(data.code === "SIGNUP_EXPIRED" ? "details" : "phone-otp");
      } else {
        check.reject();
      }
      return false;
    }
    await check.confirm();
    check.reset();
    setCode("");
    setPin("");
    setPinConfirm("");
    setStep("pin-setup");
    return true;
  }

  function verifyEmail(codeValue: string) {
    void runBusy("verifyEmail", async () => {
      await finishSignup(codeValue);
    });
  }

  function resend(channel: "phone" | "email") {
    if (check.phase !== "idle") setCode("");
    check.reset();
    void runBusy("resend", async () => {
      const res = await fetch("/api/auth/signup/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not resend");
        if (data.cooldownSec) setCooldown(data.cooldownSec);
        if (data.code === "SIGNUP_EXPIRED") setStep("details");
        return;
      }
      if (data.skipped) return;
      setCode("");
      if (channel === "email") setEmailSendFailed(false);
      if (data.channelHint) setChannelHint(data.channelHint);
      if (data.emailHint) setEmailHint(data.emailHint);
      startOtpCountdown(data.expiresInSec);
    });
  }

  function savePin(confirmValue: string) {
    if (pin !== confirmValue) {
      setError("PINs do not match");
      check.reject();
      return;
    }
    void runBusy("savePin", async () => {
      const res = await check.check(() =>
        fetch("/api/auth/pin", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin }),
        })
      );
      if (!res) {
        setError(OFFLINE_ERROR);
        check.reject();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not save PIN");
        check.reject();
        return;
      }
      await check.confirm({ leaving: true });
      setNavigating(true);
      leaveForApp();
    });
  }

  const letter = step === "phone-otp" || step === "email-otp";
  /** A refused code is explained under the title; a refused PIN, beside its boxes. */
  const errorNotice = error && !(check.rejected && letter) ? (
    <AuthNotice tone="danger">
      {error}
      {cooldown > 0 ? ` (${cooldown}s)` : ""}
    </AuthNotice>
  ) : null;

  function typeCode(value: string) {
    if (check.rejected) {
      check.typed();
      setError(null);
    }
    setCode(value);
  }

  const view =
    letter && !emailUnsent
      ? codeStepCopy(check, {
          title: copy.h,
          description: (
            <>
              Enter the {OTP_LENGTH}-digit code sent
              {step === "phone-otp" && channelHint ? ` by ${channelHint}` : ""} to{" "}
              <strong className="num font-semibold text-ink">
                {step === "phone-otp"
                  ? formatPhoneDisplay(local || phone)
                  : emailHint || email || "your email"}
              </strong>
            </>
          ),
          checking: "Checking your code",
          done: "You’re verified",
          doneBody: step === "phone-otp" ? "Your phone is confirmed." : "Your email is confirmed.",
          error,
        })
      : step === "pin-confirm"
        ? codeStepCopy(check, {
            title: copy.h,
            description: copy.d,
            checking: "Saving your PIN",
            done: "You’re all set",
            doneBody: "Opening your wallet.",
          })
        : { title: copy.h, description: copy.d };

  function goBack() {
    check.reset();
    setError(null);
    if (step === "pin-confirm") {
      setPin("");
      setPinConfirm("");
      setStep("pin-setup");
      return;
    }
    setCode("");
    setStep("details");
  }

  const form = (
    <form
      className="flex flex-col gap-4 sm:gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        // Code and PIN steps submit themselves on the last digit.
        if (step === "details") startSignup();
      }}
    >
      <AuthStepTransition stepKey={step}>
      <div className="flex flex-col gap-4 sm:gap-5">
      {googlePrefill && step === "details" && (
        <AuthNotice tone="success">
          Google verified your email. Confirm your details and add your Nigerian
          number. We’ll skip the email code after phone verification.
        </AuthNotice>
      )}

      {step === "details" && (
        <>
          <div className="flex flex-col gap-2">
            <AuthField
              name="name"
              autoComplete="name"
              label="Full name"
              icon="user"
              value={name}
              maxLength={70}
              autoFocus={googlePrefill}
              onChange={(e) => setName(e.target.value)}
              disabled={anyBusy}
            />
            <AuthField
              name="email"
              type="email"
              autoComplete="email"
              label="Email"
              icon="mail"
              value={email}
              maxLength={120}
              hint="For sign-in and receipts"
              onChange={(e) => setEmail(e.target.value)}
              disabled={anyBusy}
            />
            <AuthField
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              label="Phone number"
              icon="phone"
              value={phone}
              hint="11-digit Nigerian mobile number"
              onChange={(e) => setPhone(sanitizeNgPhoneInput(e.target.value))}
              disabled={anyBusy}
            />
          </div>
          {referral && (
            <p className="flex items-center gap-2 text-[13px] text-ink/65">
              Referral code
              <span className="font-code rounded-full bg-well px-2.5 py-0.5 text-xs font-medium text-ink">
                {referral}
              </span>
            </p>
          )}
          {errorNotice}
          <Button
            type="submit"
            fullWidth
            size="lg"
            className={AUTH_CTA}
            loading={busy === "start"}
            disabled={
              anyBusy ||
              name.trim().length < 2 ||
              !email.trim() ||
              !local
            }
          >
            {busy === "start" ? "Sending phone code…" : "Continue"}
          </Button>
          {!googlePrefill && (
            <>
              <AuthOrDivider label="or" />
              <GoogleAuthButton href={googleHref} />
            </>
          )}
          <p className="text-center text-[13px] leading-relaxed text-ink/65">
            Already have an account?{" "}
            <Link
              href="/login"
              className="inline-block py-2 font-semibold text-brand hover:underline"
            >
              Sign in
            </Link>
          </p>
        </>
      )}

      {(step === "phone-otp" || (step === "email-otp" && !emailSendFailed)) && (
        <>
          <AuthCodeField
            aria-label={
              step === "phone-otp" ? "Phone verification code" : "Email verification code"
            }
            length={OTP_LENGTH}
            value={code}
            onChange={typeCode}
            autoFocus
            phase={check.phase}
            disabled={busy === "resend" || otpRemainingSec <= 0}
            onWrongEnd={() => {
              setCode("");
              check.settle();
            }}
            onComplete={(value) => {
              if (otpRemainingSec <= 0) return;
              if (step === "phone-otp") verifyPhone(value);
              else verifyEmail(value);
            }}
          />
          {errorNotice}
          <AuthCodeActions
            hidden={check.away}
            remainingSec={otpRemainingSec}
            counting={Boolean(otpExpiresAt)}
            cooldown={cooldown}
            sending={busy === "resend"}
            disabled={anyBusy}
            onResend={() => resend(step === "phone-otp" ? "phone" : "email")}
          />
        </>
      )}

      {step === "email-otp" && emailSendFailed && (
        <>
          {errorNotice}
          <Button
            fullWidth
            size="lg"
            className={AUTH_CTA}
            loading={busy === "resend"}
            disabled={anyBusy || cooldown > 0}
            onClick={() => resend("email")}
          >
            {busy === "resend"
              ? "Sending…"
              : cooldown > 0
                ? `Try again in ${cooldown}s`
                : "Send email code again"}
          </Button>
        </>
      )}

      {step === "pin-setup" && (
        <>
          <PinCaption>Choose 4 digits</PinCaption>
          <AuthCodeField
            aria-label="Create PIN"
            length={4}
            value={pin}
            onChange={(value) => {
              setError(null);
              setPin(value);
            }}
            masked
            autoFocus
            phase="idle"
            onComplete={(value) => {
              setPin(value);
              setPinConfirm("");
              setStep("pin-confirm");
            }}
          />
          {errorNotice}
        </>
      )}

      {step === "pin-confirm" && (
        <>
          <PinCaption>{check.away ? view.title : "Enter the same 4 digits"}</PinCaption>
          <AuthCodeField
            aria-label="Confirm PIN"
            length={4}
            value={pinConfirm}
            onChange={(value) => {
              if (check.rejected) {
                check.typed();
                setError(null);
              }
              setPinConfirm(value);
            }}
            masked
            autoFocus
            phase={check.phase}
            onWrongEnd={() => {
              setPinConfirm("");
              if (pin !== pinConfirm) {
                check.reset();
                setPin("");
                setStep("pin-setup");
              } else {
                check.settle();
              }
            }}
            onComplete={(value) => savePin(value)}
          />
          {errorNotice}
        </>
      )}

      </div>
      </AuthStepTransition>

    </form>
  );

  return (
    <AuthShell
      stepKey={step}
      scene={letter ? "letter" : "wave"}
      size="short"
      title={view.title}
      description={view.description}
      progress={{ labels: ["Details", "Phone", "Email", "PIN"], index: railIndex(step) }}
      onBack={letter || step === "pin-confirm" ? goBack : undefined}
      backDisabled={anyBusy}
      footerNote={step === "details" ? <AuthLegalFooter /> : undefined}
    >
      {form}
    </AuthShell>
  );
}
