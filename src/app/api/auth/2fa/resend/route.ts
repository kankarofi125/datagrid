import { OTP_TTL_MS, requestOtp } from "@/lib/auth/otp";
import { maskEmail } from "@/lib/auth/login-2fa";
import { getSession } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

const MAX_RESENDS = 5;

/** Resend email 2FA code while pendingLogin2fa is active (enforces cooldown & max resends). */
export async function POST() {
  const session = await getSession();
  const pending =
    session.pendingLogin2fa && session.pendingLogin2fa.expiresAt > Date.now()
      ? session.pendingLogin2fa
      : null;

  if (!pending) {
    return privateJson(
      {
        error: "No pending 2FA sign-in. Enter your PIN or use Google again.",
        code: "2FA_EXPIRED",
      },
      { status: 401 }
    );
  }

  const resends = pending.resends ?? 0;
  if (resends >= MAX_RESENDS) {
    return privateJson(
      {
        error: "Resend limit reached. Start sign-in again.",
        code: "2FA_RESEND_LIMIT",
      },
      { status: 429 }
    );
  }

  const otp = await requestOtp({
    email: pending.email,
    purpose: "login_2fa",
    channels: "email",
    firstName: pending.name?.split(" ")[0] || "Customer",
    skipCooldown: false,
  });

  if (!otp.ok) {
    return privateJson(
      {
        error: otp.error || "Could not resend code",
        cooldownSec: "cooldownSec" in otp ? otp.cooldownSec : undefined,
      },
      { status: "cooldownSec" in otp && otp.cooldownSec ? 429 : 502 }
    );
  }

  const expiresInSec =
    "expiresInSec" in otp && typeof otp.expiresInSec === "number"
      ? otp.expiresInSec
      : Math.floor(OTP_TTL_MS / 1000);

  // Increment resend counter without extending session expiry indefinitely.
  session.pendingLogin2fa = {
    ...pending,
    resends: resends + 1,
  };
  await session.save();

  const hint = maskEmail(pending.email);

  return privateJson({
    ok: true,
    emailHint: hint,
    expiresInSec,
    message: `Code resent to ${hint}`,
  });
}
