"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { AUTH_CTA, AuthCodeActions, PinCaption } from "@/components/auth/AuthCodeActions";
import { AuthCodeField } from "@/components/auth/AuthCodeField";
import { AuthField } from "@/components/auth/AuthField";
import {
  AuthLegalFooter,
  AuthNotice,
  AuthShell,
  AuthTextAction,
} from "@/components/auth/AuthShell";
import {
  IdentifierToggle,
  type IdentifierMode,
} from "@/components/auth/IdentifierToggle";
import {
  AuthOrDivider,
  GoogleAuthButton,
} from "@/components/auth/GoogleAuthButton";
import { AuthStepTransition } from "@/components/auth/AuthStepTransition";
import { AuthPageSkeleton } from "@/components/auth/AuthPageSkeleton";
import { leaveForApp, warmUpApp } from "@/components/auth/leaveForApp";
import { LastTry, PinLocked } from "@/components/auth/PinHelp";
import {
  codeStepCopy,
  OFFLINE_ERROR,
  useCodeCheck,
} from "@/components/auth/useCodeCheck";
import { useSecondsLeft } from "@/hooks/useSecondsLeft";
import { cn } from "@/lib/cn";
import {
  formatPhoneDisplay,
  sanitizeNgPhoneInput,
  toLocalPhone,
  NG_LOCAL_MAX_DIGITS,
} from "@/lib/phone";
import { OTP_LENGTH, OTP_TTL_SECONDS } from "@/lib/auth/otp-constants";
import { readPinProblem, type PinProblem } from "@/lib/pin-feedback";
import { closeTouchKeyboard } from "@/lib/touch-keyboard";

const DEFAULT_OTP_TTL_SEC = OTP_TTL_SECONDS;

type Step =
  | "identify"
  | "otp"
  | "login-2fa"
  | "pin-login"
  | "reset-code"
  | "pin-setup"
  | "pin-confirm";

type BusyAction =
  | null
  | "lookup"
  | "sendOtp"
  | "resendOtp"
  | "verifyOtp"
  | "pinLogin"
  | "verify2fa"
  | "resend2fa"
  | "savePin";

function stepTitle(step: Step, emailCode: boolean, resetting: boolean) {
  switch (step) {
    case "identify":
      return {
        h: "Welcome back",
        d: "Sign in with your phone number or email.",
      };
    case "otp":
      return emailCode
        ? { h: "Check your email", d: "Enter the 6-digit code we sent you." }
        : { h: "Check your phone", d: "Enter the 6-digit code we sent you." };
    case "login-2fa":
      return {
        h: "Check your email",
        d: "Two-factor sign-in: enter the code we emailed to finish.",
      };
    case "pin-login":
      return { h: "Enter your PIN", d: "Use your 4-digit login PIN." };
    case "reset-code":
      return { h: "Check your phone", d: "Enter the 6-digit code we sent you." };
    case "pin-setup":
      return resetting
        ? { h: "Choose a new PIN", d: "Pick 4 digits you will remember." }
        : {
            h: "Create a PIN",
            d: "Choose a 4-digit PIN for sign-ins and purchases.",
          };
    case "pin-confirm":
      return { h: "Confirm your PIN", d: "Enter the same PIN once more." };
  }
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthPageSkeleton />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const params = useSearchParams();
  const googleState = params.get("google");
  const setupPin = params.get("setup") === "pin";
  const login2faParam =
    googleState === "2fa" || params.get("login") === "2fa";
  const emailFailedParam = params.get("emailFailed") === "1";
  const initialEmailHint = params.get("emailHint");

  const [mode, setMode] = useState<IdentifierMode>(() =>
    googleState === "phone" || !params.get("email") ? "phone" : "email"
  );
  const [phone, setPhone] = useState(() =>
    sanitizeNgPhoneInput(params.get("phone") || "")
  );
  const [email, setEmail] = useState(params.get("email") || "");
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [step, setStep] = useState<Step>(() => {
    if (setupPin) return "pin-setup";
    if (login2faParam) return "login-2fa";
    return "identify";
  });
  const [email2faOn, setEmail2faOn] = useState(login2faParam);
  const [error, setError] = useState<string | null>(() => {
    if (login2faParam && emailFailedParam) {
      return "Email code could not be sent. Tap “Use a phone code instead” to get it by WhatsApp or SMS.";
    }
    return null;
  });
  const [emailHint, setEmailHint] = useState<string | null>(initialEmailHint);
  /** The two-factor email never left: offer a retry, not a code box. */
  const [emailSendFailed, setEmailSendFailed] = useState(
    login2faParam && emailFailedParam
  );
  const [channelHint, setChannelHint] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(() =>
    login2faParam && !emailFailedParam
      ? Date.now() + DEFAULT_OTP_TTL_SEC * 1000
      : null
  );
  const [otpRemainingSec, setOtpRemainingSec] = useState(() =>
    login2faParam && !emailFailedParam ? DEFAULT_OTP_TTL_SEC : 0
  );
  const [otpSource, setOtpSource] = useState<"login" | "2fa-fallback" | null>(
    () => (login2faParam ? "2fa-fallback" : null)
  );
  /** The last wrong PIN: how many tries are left, or until when the account is locked. */
  const [pinProblem, setPinProblem] = useState<PinProblem | null>(null);
  const lockedSec = useSecondsLeft(pinProblem?.lockedUntil);
  /** From the first reset code until the new PIN is saved. */
  const [resetting, setResetting] = useState(false);
  const [phoneHint, setPhoneHint] = useState<string | null>(null);
  const [busy, setBusy] = useState<BusyAction>(null);
  const [navigating, setNavigating] = useState(false);
  const busyRef = useRef<BusyAction>(null);
  const check = useCodeCheck();

  useEffect(() => {
    if (step !== "identify") warmUpApp();
  }, [step]);

  async function runBusy(action: BusyAction, fn: () => Promise<void>) {
    if (busyRef.current || navigating) return;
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

  function goDashboard() {
    setNavigating(true);
    leaveForApp();
  }

  function startOtpCountdown(expiresInSec?: number) {
    const sec =
      typeof expiresInSec === "number" && expiresInSec > 0
        ? expiresInSec
        : DEFAULT_OTP_TTL_SEC;
    setOtpExpiresAt(Date.now() + sec * 1000);
    setOtpRemainingSec(sec);
  }

  function clearOtpCountdown() {
    setOtpExpiresAt(null);
    setOtpRemainingSec(0);
  }

  function startCooldown(sec?: number) {
    if (typeof sec === "number" && sec > 0) setCooldown(sec);
  }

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

  const local = toLocalPhone(phone);
  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  /** Code went to email (not the phone fallback used by two-factor). */
  const emailCode = mode === "email" && otpSource !== "2fa-fallback";
  const copy = useMemo(
    () =>
      step === "identify" && googleState === "phone"
        ? {
            h: "Add your phone number",
            d: "Google is verified. Add a Nigerian number to secure your wallet.",
          }
        : step === "login-2fa" && emailSendFailed
          ? {
              h: "Email not sent",
              d: "Try sending it again, or get a code on your phone.",
            }
          : stepTitle(step, emailCode, resetting),
    [googleState, step, emailCode, emailSendFailed, resetting]
  );

  const googleNotice =
    params.get("session") === "expired"
      ? "Your session expired after 10 minutes of inactivity. Sign in again."
      : googleMessage(googleState);

  const referral = params.get("ref");
  const googleHref = `/api/auth/google/start${
    referral ? `?ref=${encodeURIComponent(referral)}` : ""
  }`;

  function signupHref() {
    const q = new URLSearchParams();
    if (mode === "phone" && local) q.set("phone", local);
    if (mode === "email" && email.trim()) q.set("email", email.trim());
    if (referral) q.set("ref", referral);
    const s = q.toString();
    return s ? `/signup?${s}` : "/signup";
  }

  function continueIdentify() {
    if (mode === "phone" && !local) {
      setError("Enter a valid 11-digit Nigerian number");
      return;
    }
    if (mode === "email" && !emailLooksValid) {
      setError("Enter a valid email address");
      return;
    }

    // On a phone the envelope folds next: give it the whole screen.
    const screenClear = closeTouchKeyboard();
    void runBusy(
      googleState === "phone" ? "sendOtp" : "lookup",
      async () => {
        if (googleState === "phone") {
          await sendOtpRequest({ googleLink: true });
          return;
        }

        const lookupRes = await fetch("/api/auth/lookup", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            mode === "email" ? { email: email.trim() } : { phone }
          ),
        });
        const lookup = await lookupRes.json().catch(() => ({}));
        if (!lookupRes.ok) {
          setError(lookup.error || "Could not check account");
          return;
        }

        setEmail2faOn(Boolean(lookup.email2fa));
        if (lookup.emailHint) setEmailHint(lookup.emailHint);
        if (lookup.phoneLocal) {
          setPhone(
            String(lookup.phoneLocal)
              .replace(/\D/g, "")
              .slice(0, NG_LOCAL_MAX_DIGITS)
          );
        }

        if (lookup.isNew || !lookup.exists) {
          setError(
            mode === "email"
              ? "No account for this email."
              : "No account for this number."
          );
          return;
        }

        if (lookup.hasPin) {
          await screenClear;
          setPin("");
          setResetting(false);
          setPinProblem(
            lookup.pinLockedSec
              ? readPinProblem({ code: "PIN_LOCKED", retryAfterSec: lookup.pinLockedSec })
              : null
          );
          setStep("pin-login");
          return;
        }

        // Existing account without PIN → OTP then PIN setup
        setBusy("sendOtp");
        busyRef.current = "sendOtp";
        await sendOtpRequest({});
      }
    );
  }

  async function sendOtpRequest(opts: {
    resend?: boolean;
    googleLink?: boolean;
  }) {
    if (check.phase !== "idle") setCode("");
    check.reset();
    const as2faFallback =
      !opts.googleLink &&
      (otpSource === "2fa-fallback" || step === "login-2fa");

    const body: Record<string, unknown> = {
      googleLink: opts.googleLink === true,
      skipCooldown: as2faFallback || Boolean(opts.resend),
      useSessionPhone: as2faFallback,
    };

    if (as2faFallback) {
      // server resolves phone from session
    } else if (opts.googleLink || mode === "phone") {
      body.phone = phone;
    } else {
      body.email = email.trim();
    }

    const otpRes = await fetch("/api/auth/otp/request", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const otp = await otpRes.json().catch(() => ({}));
    if (!otpRes.ok) {
      setError(otp.error || "Could not send OTP");
      startCooldown(otp.cooldownSec);
      if (otp.code === "2FA_PIN_REQUIRED") setStep("pin-login");
      if (otp.code === "ACCOUNT_REQUIRED") {
        // keep error; show create account link via error + secondary CTA
      }
      return;
    }
    if (otp.phoneLocal) {
      setPhone(
        String(otp.phoneLocal).replace(/\D/g, "").slice(0, NG_LOCAL_MAX_DIGITS)
      );
    }
    if (otp.emailHint) setEmailHint(otp.emailHint);
    setChannelHint(otp.channelHint || null);
    setCode("");
    if (!as2faFallback && mode === "phone") setEmailHint(otp.emailHint || null);
    setOtpSource(as2faFallback ? "2fa-fallback" : "login");
    startOtpCountdown(otp.expiresInSec);
    setStep(as2faFallback ? "otp" : "otp");
  }

  function verifyOtp(codeValue: string) {
    if (codeValue.length < OTP_LENGTH) return;
    void runBusy("verifyOtp", async () => {
      const res = await check.check(() =>
        fetch("/api/auth/otp/verify", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone: mode === "phone" || googleState === "phone" ? phone : undefined,
            email: mode === "email" ? email.trim() : undefined,
            code: codeValue,
            referral: params.get("ref") || undefined,
            googleLink: googleState === "phone",
          }),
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
        if (data.code === "2FA_FIRST_FACTOR_REQUIRED") {
          check.reset();
          setStep("pin-login");
          setPin("");
          return;
        }
        check.reject();
        return;
      }
      if (data.needsPinSetup) {
        await check.confirm();
        chooseNewPin();
        return;
      }
      await check.confirm({ leaving: true });
      goDashboard();
    });
  }

  function loginWithPin(pinValue: string) {
    if (pinValue.length < 4) return;
    void runBusy("pinLogin", async () => {
      const res = await check.check(() =>
        fetch("/api/auth/pin/login", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            mode === "email"
              ? { email: email.trim(), pin: pinValue }
              : { phone, pin: pinValue }
          ),
        })
      );
      if (!res) {
        setError(OFFLINE_ERROR);
        check.reject();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Incorrect PIN");
        if (data.code !== "PIN_REQUIRED") {
          check.reject();
        } else {
          check.reset();
          setBusy("sendOtp");
          busyRef.current = "sendOtp";
          await sendOtpRequest({});
        }
        setPinProblem(readPinProblem(data));
        return;
      }
      if (data.needs2fa) {
        check.reset();
        setEmailHint(data.emailHint || null);
        setEmail2faOn(true);
        setOtpSource("2fa-fallback");
        setCode("");
        setEmailSendFailed(Boolean(data.emailFailed));
        if (data.emailFailed) {
          setError(
            data.message ||
              "Email code could not be sent. Tap “Use a phone code instead”."
          );
          clearOtpCountdown();
        } else {
          startOtpCountdown(data.expiresInSec);
        }
        setStep("login-2fa");
        return;
      }
      await check.confirm({ leaving: true });
      goDashboard();
    });
  }

  function verifyLogin2fa(codeValue: string) {
    if (codeValue.length < OTP_LENGTH) return;
    void runBusy("verify2fa", async () => {
      const res = await check.check(() =>
        fetch("/api/auth/otp/verify", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: codeValue,
            login2fa: true,
            purpose: "login2fa",
          }),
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
        if (data.code === "2FA_EXPIRED") {
          check.reset();
          setStep("identify");
          setPin("");
          setCode("");
          clearOtpCountdown();
          return;
        }
        check.reject();
        return;
      }
      if (data.needsPinSetup || data.resetPin) {
        await check.confirm();
        chooseNewPin();
        return;
      }
      await check.confirm({ leaving: true });
      goDashboard();
    });
  }

  function retryLoginEmail() {
    if (check.phase !== "idle") setCode("");
    check.reset();
    void runBusy("resend2fa", async () => {
      const res = await fetch("/api/auth/2fa/resend", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not send the email code");
        startCooldown(data.cooldownSec);
        if (data.code === "2FA_EXPIRED" || data.code === "2FA_RESEND_LIMIT") {
          setStep("identify");
          setPin("");
          clearOtpCountdown();
        }
        return;
      }
      if (data.emailHint) setEmailHint(data.emailHint);
      setEmailSendFailed(false);
      setCode("");
      startOtpCountdown(data.expiresInSec);
    });
  }

  function requestOtp(opts: { resend?: boolean } = {}) {
    void runBusy(opts.resend ? "resendOtp" : "sendOtp", async () => {
      await sendOtpRequest(opts);
    });
  }

  const account = () => (mode === "email" ? { email: email.trim() } : { phone });

  function post(url: string, body: object) {
    return fetch(url, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  /** The code always goes to the account's phone, also when signing in by email. */
  function resetPin({ resend = false } = {}) {
    if (!resend && resetting && otpRemainingSec > 0) {
      // Came back from the code step: the code that was sent still works.
      check.reset();
      setError(null);
      setStep("reset-code");
      return;
    }
    if (check.phase !== "idle") setCode("");
    check.reset();
    void runBusy(resend ? "resendOtp" : "sendOtp", async () => {
      const res = await post("/api/auth/pin/reset/request", account()).catch(() => null);
      const data = await res?.json().catch(() => ({}));
      if (!res?.ok) {
        setError(res ? data.error || "Could not send a code. Try again." : OFFLINE_ERROR);
        startCooldown(data?.cooldownSec);
        return;
      }
      setPhoneHint(data.phoneHint || null);
      setChannelHint(data.channelHint || null);
      setCode("");
      setResetting(true);
      startOtpCountdown(data.expiresInSec);
      setStep("reset-code");
    });
  }

  function verifyResetCode(codeValue: string) {
    if (codeValue.length < OTP_LENGTH) return;
    void runBusy("verifyOtp", async () => {
      const res = await check.check(() =>
        post("/api/auth/pin/reset/verify", { ...account(), code: codeValue })
      );
      if (!res) {
        setError(OFFLINE_ERROR);
        check.reject();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Incorrect code");
        check.reject();
        return;
      }
      if (data.needs2fa) {
        check.reset();
        setEmailHint(data.emailHint || null);
        setEmail2faOn(true);
        setCode("");
        setEmailSendFailed(Boolean(data.emailFailed));
        if (data.emailFailed) clearOtpCountdown();
        else startOtpCountdown(data.expiresInSec);
        setStep("login-2fa");
        return;
      }
      await check.confirm();
      chooseNewPin();
    });
  }

  function chooseNewPin() {
    check.reset();
    clearOtpCountdown();
    setPinProblem(null);
    setCode("");
    setPin("");
    setPinConfirm("");
    setStep("pin-setup");
  }

  function savePinAndEnter(confirmValue: string) {
    if (confirmValue.length < 4) return;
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
      if (!res.ok && resetting && (res.status === 401 || data.code === "OTP_REQUIRED")) {
        // The ten minutes for choosing it are over.
        check.reset();
        setResetting(false);
        setPin("");
        setError("That took too long. Reset your PIN again with a new code.");
        setStep("pin-login");
        return;
      }
      if (!res.ok) {
        setError(data.error || "Could not save PIN");
        check.reject();
        return;
      }
      await check.confirm({ leaving: true });
      goDashboard();
    });
  }

  const anyBusy = busy !== null || navigating;
  const otpSendBusy = busy === "sendOtp" || busy === "resendOtp";
  const showNoAccount =
    error &&
    (error.toLowerCase().includes("no account") ||
      error.toLowerCase().includes("create an account"));

  const letter = step === "otp" || step === "login-2fa" || step === "reset-code";
  /** The sign-in PIN step shares the envelope scene, but not the wording about codes. */
  const onLetter = letter || step === "pin-login";
  /** On the envelope a refusal is explained under the title; elsewhere, beside the boxes. */
  const errorNotice = error && !(check.rejected && onLetter) ? (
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

  function typePin(value: string) {
    if (check.rejected) {
      check.typed();
      setError(null);
    }
    setPin(value);
  }

  const accountName = mode === "email" ? emailHint || email : formatPhoneDisplay(local || phone);
  const phoneCode = step === "otp" || step === "reset-code";
  const sentTo =
    step === "login-2fa"
      ? emailHint || "your email"
      : step === "reset-code" && mode === "email"
        ? phoneHint || "your phone"
        : step === "otp" && (channelHint === "email" || emailCode)
          ? emailHint || email
          : formatPhoneDisplay(local || phone) || "your phone";
  const pinStep = step === "pin-login" || step === "pin-confirm";
  const locked = step === "pin-login" && lockedSec > 0;
  const lastTry = step === "pin-login" && pinProblem?.attemptsLeft === 1;
  const view =
    locked && !check.away
      ? {
          title: "Account locked",
          description: "Too many wrong PINs. Wait until the time is up, or reset your PIN.",
        }
      : letter && !(step === "login-2fa" && emailSendFailed)
      ? codeStepCopy(check, {
          title: copy.h,
          description: (
            <>
              Enter the {OTP_LENGTH}-digit code sent
              {phoneCode && channelHint && channelHint !== "email"
                ? ` by ${channelHint}`
                : ""}{" "}
              to <strong className="num font-semibold text-ink">{sentTo}</strong>
            </>
          ),
          checking: "Checking your code",
          done: "You’re verified",
          error,
        })
      : pinStep
        ? codeStepCopy(check, {
            title: copy.h,
            description:
              step === "pin-login" ? (
                <>
                  For <span className="num font-semibold text-ink">{accountName}</span>
                </>
              ) : (
                copy.d
              ),
            checking: step === "pin-login" ? "Checking your PIN" : "Saving your PIN",
            done: step === "pin-login" ? "You’re in" : "You’re all set",
            retry: lastTry ? "One try left" : undefined,
            error: step === "pin-login" ? error : null,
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
    if (step === "reset-code") {
      // The code sent stays good: asking for the reset again returns to it.
      setPin("");
      setStep("pin-login");
      return;
    }
    if (step === "otp" && otpSource === "2fa-fallback") {
      setStep("login-2fa");
    } else {
      setStep("identify");
      setPin("");
      setResetting(false);
    }
    clearOtpCountdown();
  }

  const form = (
    <form
      className="flex flex-col gap-4 sm:gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        // Code and PIN steps submit themselves on the last digit.
        if (step === "identify") continueIdentify();
      }}
    >
      <AuthStepTransition stepKey={step}>
      <div className="flex flex-col gap-4 sm:gap-5">
      {step === "identify" && (
        <>
          {googleNotice && (
            <AuthNotice
              tone={googleState === "phone" ? "success" : "danger"}
            >
              {googleNotice}
            </AuthNotice>
          )}

          {googleState !== "phone" && (
            <IdentifierToggle
              value={mode}
              disabled={anyBusy}
              onChange={(m) => {
                setMode(m);
                setError(null);
              }}
            />
          )}

          {mode === "phone" || googleState === "phone" ? (
            <AuthField
              key="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              label="Phone number"
              icon="phone"
              value={phone}
              autoFocus
              hint="11-digit Nigerian mobile number"
              onChange={(e) => setPhone(sanitizeNgPhoneInput(e.target.value))}
              disabled={anyBusy}
            />
          ) : (
            <AuthField
              key="email"
              name="email"
              type="email"
              autoComplete="email"
              label="Email"
              icon="mail"
              value={email}
              maxLength={120}
              autoFocus
              onChange={(e) => setEmail(e.target.value)}
              disabled={anyBusy}
            />
          )}

          {errorNotice}

          <Button
            type="submit"
            fullWidth
            size="lg"
            className={AUTH_CTA}
            loading={busy === "lookup" || busy === "sendOtp"}
            disabled={
              anyBusy ||
              (mode === "phone" || googleState === "phone"
                ? !local
                : !emailLooksValid)
            }
          >
            {busy === "lookup"
              ? "Checking…"
              : busy === "sendOtp"
                ? "Sending code…"
                : "Continue"}
          </Button>

          {showNoAccount && (
            <Link
              href={signupHref()}
              className="pressable -mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-control border border-brand/30 bg-brand-soft text-sm font-semibold text-brand-hover"
            >
              <Icon name="plus" size={16} />
              Create account
            </Link>
          )}

          {googleState !== "phone" && (
            <>
              <AuthOrDivider label="or" />
              <GoogleAuthButton href={googleHref} />
              <p className="text-center text-[13px] leading-relaxed text-ink/65">
                New here?{" "}
                <Link
                  href={signupHref()}
                  className="inline-block py-2 font-semibold text-brand hover:underline"
                >
                  Create account
                </Link>
              </p>
            </>
          )}
        </>
      )}

      {step === "otp" && (
        <>
          <AuthCodeField
            aria-label="One-time password"
            length={OTP_LENGTH}
            value={code}
            onChange={typeCode}
            autoFocus
            phase={check.phase}
            disabled={otpSendBusy}
            onWrongEnd={() => {
              setCode("");
              check.settle();
            }}
            onComplete={(value) => {
              if (otpRemainingSec > 0) verifyOtp(value);
            }}
          />
          {errorNotice}
          <AuthCodeActions
            hidden={check.away}
            remainingSec={otpRemainingSec}
            counting={Boolean(otpExpiresAt)}
            cooldown={cooldown}
            sending={otpSendBusy}
            disabled={anyBusy}
            onResend={() => requestOtp({ resend: true })}
          />
        </>
      )}

      {step === "login-2fa" && (
        <>
          {emailSendFailed ? (
            <>
              {errorNotice}
              <Button
                fullWidth
                size="lg"
                className={AUTH_CTA}
                loading={busy === "resend2fa"}
                disabled={anyBusy || cooldown > 0}
                onClick={retryLoginEmail}
              >
                {busy === "resend2fa"
                  ? "Sending…"
                  : cooldown > 0
                    ? `Try again in ${cooldown}s`
                    : "Send email code again"}
              </Button>
            </>
          ) : (
            <>
              <AuthCodeField
                aria-label="Email two-factor code"
                length={OTP_LENGTH}
                value={code}
                onChange={typeCode}
                autoFocus
                phase={check.phase}
                disabled={busy === "resend2fa"}
                onWrongEnd={() => {
                  setCode("");
                  check.settle();
                }}
                onComplete={(value) => {
                  if (otpRemainingSec > 0) verifyLogin2fa(value);
                }}
              />
              {errorNotice}
              <AuthCodeActions
                hidden={check.away}
                remainingSec={otpRemainingSec}
                counting={Boolean(otpExpiresAt)}
                cooldown={cooldown}
                sending={busy === "resend2fa"}
                disabled={anyBusy}
                onResend={retryLoginEmail}
              />
            </>
          )}
          {/* A PIN reset has used the phone already: the email is the second proof. */}
          {!resetting && (
            <div
              inert={check.away}
              className={cn("transition-opacity duration-200", check.away && "opacity-0")}
            >
              <AuthTextAction
                tone="muted"
                disabled={anyBusy}
                loading={busy === "sendOtp"}
                onClick={() => {
                  setOtpSource("2fa-fallback");
                  requestOtp({});
                }}
              >
                {busy === "sendOtp"
                  ? "Sending phone code…"
                  : "Use a phone code instead"}
              </AuthTextAction>
            </div>
          )}
        </>
      )}

      {step === "pin-login" && (
        <>
          {locked && check.phase === "idle" ? (
            <PinLocked seconds={lockedSec} resetting={otpSendBusy} onReset={() => resetPin()} />
          ) : (
            <AuthCodeField
              aria-label="Login PIN"
              length={4}
              value={pin}
              onChange={typePin}
              masked
              autoFocus
              phase={check.phase}
              disabled={otpSendBusy}
              onWrongEnd={() => {
                setPin("");
                check.settle();
                if (locked) {
                  // The clock takes over from here.
                  check.typed();
                  setError(null);
                }
              }}
              onComplete={(value) => loginWithPin(value)}
            />
          )}
          {errorNotice}
          <div
            inert={check.away}
            className={cn(
              "flex flex-col items-center text-center transition-opacity duration-200",
              check.away && "opacity-0"
            )}
          >
            {lastTry && <LastTry resetting={otpSendBusy} onReset={() => resetPin()} />}
            {email2faOn && !locked && (
              <p className="py-1 text-xs leading-relaxed text-ink/65">
                Two-factor is on. Enter your PIN, then the email code.
              </p>
            )}
            {!locked && !lastTry && (
              <AuthTextAction disabled={anyBusy} loading={otpSendBusy} onClick={() => resetPin()}>
                {otpSendBusy ? "Sending code…" : "Forgot PIN? Reset it"}
              </AuthTextAction>
            )}
            {mode === "email" && !email2faOn && (
              <AuthTextAction tone="muted" disabled={anyBusy} onClick={() => requestOtp({})}>
                Sign in with an email code
              </AuthTextAction>
            )}
          </div>
        </>
      )}

      {step === "reset-code" && (
        <>
          <AuthCodeField
            aria-label="PIN reset code"
            length={OTP_LENGTH}
            value={code}
            onChange={typeCode}
            autoFocus
            phase={check.phase}
            disabled={otpSendBusy}
            onWrongEnd={() => {
              setCode("");
              check.settle();
            }}
            onComplete={(value) => {
              if (otpRemainingSec > 0) verifyResetCode(value);
            }}
          />
          {errorNotice}
          <AuthCodeActions
            hidden={check.away}
            remainingSec={otpRemainingSec}
            counting={Boolean(otpExpiresAt)}
            cooldown={cooldown}
            sending={otpSendBusy}
            disabled={anyBusy}
            onResend={() => resetPin({ resend: true })}
          />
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
              setError(null);
              setStep("pin-confirm");
            }}
          />
          {errorNotice}
          {resetting && (
            // They are signed in by now, and someone else may have caused the lock.
            <AuthTextAction tone="muted" disabled={anyBusy} onClick={goDashboard}>
              Keep my current PIN
            </AuthTextAction>
          )}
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
            onComplete={(value) => savePinAndEnter(value)}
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
      scene={onLetter ? "letter" : "wave"}
      size={step === "identify" ? "tall" : "short"}
      title={view.title}
      description={view.description}
      onBack={step === "identify" || step === "pin-setup" ? undefined : goBack}
      backDisabled={anyBusy}
      footerNote={step === "identify" ? <AuthLegalFooter /> : undefined}
    >
      {form}
    </AuthShell>
  );
}

function googleMessage(state: string | null) {
  switch (state) {
    case "phone":
      return "Google account verified. Add your Nigerian number once, then confirm the code to finish linking.";
    case "2fa":
      return "Google verified. Enter the email code we just sent to finish two-factor sign-in.";
    case "cancelled":
      return "Google sign-in was cancelled. You can try again or continue with phone or email.";
    case "expired":
      return "Google sign-in could not complete (session cookies missing). Allow cookies for this site, use one tab only, and try Continue with Google again.";
    case "mismatch":
      return "This Google sign-in no longer matches the original request. Close extra tabs and try Continue with Google once more.";
    case "invalid":
      return "That Google sign-in request could not be verified. Please try again.";
    case "suspended":
      return "This DataGrid account is suspended. Contact support for help.";
    case "config":
      return "Google sign-in is not configured yet. Continue with your phone or email for now.";
    case "unavailable":
      return "Google sign-in is temporarily unavailable. Please try again or use phone/email.";
    case "session":
      return "Google verified you, but we could not open your DataGrid session (cookie blocked or expired). Allow cookies, then try Continue with Google again.";
    default:
      return null;
  }
}


