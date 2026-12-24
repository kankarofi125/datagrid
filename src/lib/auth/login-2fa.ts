import "server-only";

import type { IronSession } from "iron-session";
import { OTP_TTL_SECONDS, requestOtp } from "@/lib/auth/otp";
import { PENDING_2FA_SESSION_MS } from "@/lib/auth/resolve-account-phone";
import type { SessionData } from "@/lib/auth/session";

export type Login2faUser = {
  id: string;
  phone: string;
  email: string | null;
  name: string | null;
  role: string;
  totpEnabled: boolean;
  googleSub?: string | null;
};

export function maskEmail(email: string): string {
  const [localPart, domain] = email.split("@");
  if (!domain) return "***";
  if (localPart.length <= 2) return `*@${domain}`;
  return `${localPart[0]}***@${domain}`;
}

export async function parkPending2fa(
  session: IronSession<SessionData>,
  user: Login2faUser,
  email: string,
  opts?: {
    googleSub?: string | null;
    googleAvatar?: string | null;
    googleName?: string | null;
    resetPin?: boolean;
    ttlMs?: number;
  }
) {
  session.isLoggedIn = false;
  delete session.sid;
  delete session.loginAt;
  delete session.userId;
  delete session.phone;
  delete session.role;
  delete session.adminUsername;
  delete session.pendingGoogle;
  delete session.pendingSecurity;
  session.pendingLogin2fa = {
    userId: user.id,
    phone: user.phone,
    email,
    googleSub: opts?.googleSub || user.googleSub || undefined,
    googleAvatar: opts?.googleAvatar || undefined,
    googleName: opts?.googleName || undefined,
    name: user.name,
    role: user.role,
    resends: 0,
    resetPin: opts?.resetPin,
    expiresAt: Date.now() + (opts?.ttlMs ?? PENDING_2FA_SESSION_MS),
  };
  await session.save();
}

export async function startEmail2faChallenge(
  session: IronSession<SessionData>,
  user: Login2faUser,
  opts?: {
    emailOverride?: string;
    firstName?: string;
    googleSub?: string | null;
    googleAvatar?: string | null;
    googleName?: string | null;
    resetPin?: boolean;
  }
): Promise<
  | {
      ok: true;
      emailHint: string;
      email: string;
      expiresInSec: number;
      phoneFallback: true;
    }
  | {
      ok: false;
      error: string;
      phoneFallback?: true;
      emailHint?: string;
      email?: string;
      expiresInSec?: number;
    }
> {
  const email = (opts?.emailOverride || user.email || "").trim().toLowerCase();
  if (!user.totpEnabled) {
    return { ok: false, error: "2FA is not enabled for this account" };
  }
  if (!email || !email.includes("@")) {
    return {
      ok: false,
      error: "Add an email on your profile to use email 2FA.",
    };
  }
  if (!user.phone?.trim()) {
    return {
      ok: false,
      error: "No phone number on this account. Contact support.",
    };
  }

  await parkPending2fa(session, user, email, {
    googleSub: opts?.googleSub || user.googleSub,
    googleAvatar: opts?.googleAvatar,
    googleName: opts?.googleName,
    resetPin: opts?.resetPin,
    ttlMs: PENDING_2FA_SESSION_MS,
  });

  const emailHint = maskEmail(email);

  const otp = await requestOtp({
    email,
    purpose: "login_2fa",
    channels: "email",
    firstName: opts?.firstName || user.name?.split(" ")[0] || "Customer",
    skipCooldown: true,
  });

  if (!otp.ok) {
    console.error("[login-2fa] email send failed", otp.error);
    return {
      ok: false,
      error: otp.error,
      phoneFallback: true,
      emailHint,
      email,
      expiresInSec: OTP_TTL_SECONDS,
    };
  }

  const expiresInSec =
    "expiresInSec" in otp && typeof otp.expiresInSec === "number"
      ? otp.expiresInSec
      : OTP_TTL_SECONDS;

  console.info("[login-2fa] challenge started", {
    userId: user.id,
    emailHint,
    delivered: otp.channels,
    expiresInSec,
  });

  return {
    ok: true,
    emailHint,
    email,
    expiresInSec,
    phoneFallback: true,
  };
}

export function email2faLoginPath(result: {
  emailHint: string;
  source?: "google" | "pin";
  emailFailed?: boolean;
}): string {
  const qs = new URLSearchParams({
    google: "2fa",
    emailHint: result.emailHint,
  });
  if (result.source === "pin") qs.set("login", "2fa");
  if (result.emailFailed) qs.set("emailFailed", "1");
  return `/login?${qs.toString()}`;
}
