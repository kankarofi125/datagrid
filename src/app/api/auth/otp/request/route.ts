import { requestOtp } from "@/lib/auth/otp";
import { resolveAccountPhoneFromSession } from "@/lib/auth/resolve-account-phone";
import {
  maskEmail,
  normalizeEmail,
  resolveUserByIdentifier,
} from "@/lib/auth/resolve-identifier";
import { maskDestination } from "@/lib/auth/security-action";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { toE164, toLocalPhone } from "@/lib/phone";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`otp-req:${ip}`, {
      limit: 15,
      windowSec: 300,
    });
    if (!rl.allowed) {
      return privateJson(
        {
          error: "Too many verification requests. Wait a moment and try again.",
          cooldownSec: rl.retryAfterSec,
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    let phone = String(body.phone || "");
    const emailInput = normalizeEmail(String(body.email || ""));
    const session = await getSession();

    const pendingGoogleLive =
      session.pendingGoogle && session.pendingGoogle.expiresAt > Date.now()
        ? session.pendingGoogle
        : null;
    const pending2faLive =
      session.pendingLogin2fa && session.pendingLogin2fa.expiresAt > Date.now()
        ? session.pendingLogin2fa
        : null;

    if (body.googleLink === true && !pendingGoogleLive) {
      delete session.pendingGoogle;
      await session.save();
      return privateJson(
        {
          error:
            "Your Google sign-in expired. Please continue with Google again.",
          code: "GOOGLE_LINK_EXPIRED",
        },
        { status: 401 }
      );
    }

    const useSessionPhone = body.useSessionPhone === true;

    // "Use OTP instead" after Google / email 2FA — only with first factor parked.
    if (useSessionPhone) {
      if (!pending2faLive && !pendingGoogleLive) {
        return privateJson(
          {
            error:
              "Sign-in session expired. Enter your PIN or continue with Google first.",
            code: "SESSION_EXPIRED",
          },
          { status: 401 }
        );
      }

      const resolved = await resolveAccountPhoneFromSession(session, {
        clientPhone: "",
      });

      if (!resolved.ok) {
        return privateJson(
          { error: resolved.error, code: resolved.code },
          { status: resolved.code === "SUSPENDED" ? 403 : 400 }
        );
      }

      phone = resolved.result.phone;

      if (session.pendingLogin2fa && resolved.result.userId) {
        session.pendingLogin2fa = {
          ...session.pendingLogin2fa,
          phone: resolved.result.phone,
          email: resolved.result.email || session.pendingLogin2fa.email,
        };
        await session.save();
      }
    }

    // --- Email-identifier login OTP (existing accounts only) ---
    if (emailInput && !phone && !useSessionPhone) {
      const resolved = await resolveUserByIdentifier({ email: emailInput });
      if (!resolved.ok) {
        return privateJson(
          {
            error:
              "No account for this email. Create an account to join the grid.",
            code: "ACCOUNT_REQUIRED",
            signup: true,
          },
          { status: 404 }
        );
      }
      const user = resolved.user;
      if (!user.isActive) {
        return privateJson(
          {
            error: "This account is suspended. Contact support.",
            code: "ACCOUNT_SUSPENDED",
          },
          { status: 403 }
        );
      }
      const matchesPending2fa =
        Boolean(pending2faLive) && pending2faLive?.userId === user.id;

      if (user.totpEnabled && user.pinHash && !matchesPending2fa) {
        return privateJson(
          {
            error:
              "This account uses email 2FA. Enter your PIN first, then complete the email code.",
            code: "2FA_PIN_REQUIRED",
          },
          { status: 403 }
        );
      }

      const result = await requestOtp({
        email: user.email || emailInput,
        purpose: matchesPending2fa ? "login_2fa" : "login",
        channels: "email",
        firstName: user.name?.split(" ")[0],
        skipCooldown: false,
      });
      if (!result.ok) {
        return privateJson(
          { error: result.error, cooldownSec: result.cooldownSec },
          { status: 400 }
        );
      }
      return privateJson({
        ok: true,
        identifierType: "email",
        emailHint: maskEmail(user.email || emailInput),
        phoneHint: user.phoneLocal
          ? maskDestination(user.phoneLocal, "phone")
          : null,
        channels: "channels" in result ? result.channels : ["email"],
        channelHint: "email",
        expiresInSec: "expiresInSec" in result ? result.expiresInSec : 120,
        exists: true,
        hasPin: Boolean(user.pinHash),
        isNew: false,
      });
    }

    const e164Preview = toE164(phone);
    let phoneUser: {
      id: string;
      pinHash: string | null;
      totpEnabled: boolean;
      email: string | null;
      isActive: boolean;
    } | null = null;

    if (e164Preview) {
      const existing = await prisma.user.findUnique({
        where: { phone: e164Preview },
        select: {
          id: true,
          isActive: true,
          totpEnabled: true,
          email: true,
          pinHash: true,
        },
      });
      phoneUser = existing;
      if (existing && !existing.isActive) {
        return privateJson(
          {
            error: "This account is suspended. Contact support.",
            code: "ACCOUNT_SUSPENDED",
          },
          { status: 403 }
        );
      }

      const matchesPending2fa =
        Boolean(pending2faLive) &&
        Boolean(existing) &&
        pending2faLive?.userId === existing?.id;

      if (matchesPending2fa && pending2faLive?.resetPin) {
        return privateJson(
          {
            error: "Your phone is confirmed. Enter the code from your email to go on.",
            code: "RESET_NEEDS_EMAIL",
          },
          { status: 403 }
        );
      }

      // Block public OTP as sole login when email 2FA is on (even if pendingGoogle is set).
      if (
        existing?.totpEnabled &&
        existing.email &&
        existing.pinHash &&
        !matchesPending2fa
      ) {
        return privateJson(
          {
            error:
              "This account uses email 2FA. Enter your PIN first, then complete the email code.",
            code: "2FA_PIN_REQUIRED",
          },
          { status: 403 }
        );
      }

      // Login OTP for unknown phone: only permitted for active Google signup link (no public allowNew).
      if (!existing && !pendingGoogleLive) {
        return privateJson(
          {
            error:
              "No account for this number. Create an account with your name, email, and phone.",
            code: "ACCOUNT_REQUIRED",
            signup: true,
            phoneLocal: toLocalPhone(phone),
          },
          { status: 404 }
        );
      }
    }

    // Never let callers force email channel or bypass cooldown via body flags.
    const requestedChannel =
      typeof body.channels === "string"
        ? body.channels.trim().toLowerCase()
        : "";
    const safePhoneChannel =
      requestedChannel === "sms" || requestedChannel === "whatsapp"
        ? requestedChannel
        : undefined;

    const is2faFallback =
      Boolean(pending2faLive) &&
      (useSessionPhone ||
        (Boolean(phoneUser) && pending2faLive?.userId === phoneUser?.id));

    const result = await requestOtp({
      phone,
      purpose: is2faFallback ? "login_2fa" : "login",
      channels: safePhoneChannel,
      skipCooldown: false,
    });
    if (!result.ok) {
      return privateJson(
        { error: result.error, cooldownSec: result.cooldownSec },
        { status: 400 }
      );
    }

    const e164 = toE164(phone) || result.phone;
    const delivered = "channels" in result ? result.channels || [] : [];
    const channelHint = delivered.includes("sms")
      ? "SMS"
      : delivered.includes("whatsapp")
        ? "WhatsApp"
        : null;

    return privateJson({
      ok: true,
      identifierType: "phone",
      phoneHint: maskDestination(result.phoneLocal || toLocalPhone(e164) || "", "phone"),
      phoneLocal: useSessionPhone ? undefined : result.phoneLocal || toLocalPhone(e164),
      channels: delivered,
      channelHint,
      expiresInSec: "expiresInSec" in result ? result.expiresInSec : 120,
      exists: Boolean(phoneUser),
      hasPin: Boolean(phoneUser?.pinHash),
      isNew: !phoneUser,
    });
  } catch (err) {
    console.error("[otp/request]", err);
    return privateJson(
      {
        error: "Login service temporarily unavailable. Try again.",
        code: "OTP_FAILED",
      },
      { status: 500 }
    );
  }
}
