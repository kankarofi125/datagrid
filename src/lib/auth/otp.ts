import { randomInt } from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { toE164, toLocalPhone } from "@/lib/phone";
import { isBrevoConfigured, sendBrevoOtpEmail } from "@/lib/email/brevo";
import {
  isSendchampLive,
  normalizeOtpChannel,
  sendchampConfirmOtp,
  sendchampNumberHasWhatsapp,
  sendchampSendOtp,
} from "@/lib/sendchamp";
import {
  OTP_LENGTH,
  OTP_TTL_MS,
  OTP_TTL_MINUTES,
  OTP_TTL_SECONDS,
} from "@/lib/auth/otp-constants";

export {
  OTP_LENGTH,
  OTP_TTL_MS,
  OTP_TTL_MINUTES,
  OTP_TTL_SECONDS,
} from "@/lib/auth/otp-constants";

export type OtpPurpose =
  | "login"
  | "login_2fa"
  | "signup_phone"
  | "signup_email"
  | "pin_change"
  | "pin_reset"
  | "email_change"
  | "email_clear";

const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 45_000;
const TOKEN_LENGTH = OTP_LENGTH;

export type PhoneOtpTransport = "whatsapp" | "sms";

function parseChannels(raw?: string): {
  phone: PhoneOtpTransport | null;
  email: boolean;
} {
  const value = (raw || process.env.OTP_CHANNELS || "whatsapp")
    .trim()
    .toLowerCase();

  if (value === "both") return { phone: "whatsapp", email: true };
  if (value === "email") return { phone: null, email: true };
  if (value === "sms") return { phone: "sms", email: false };
  if (value === "whatsapp" || value === "wa") {
    return { phone: "whatsapp", email: false };
  }

  const parts = value.split(/[,\s|]+/).filter(Boolean);
  let phone: PhoneOtpTransport | null = null;
  let email = false;
  for (const p of parts) {
    if (p === "email") email = true;
    else if (p === "sms") phone = "sms";
    else if (p === "whatsapp" || p === "wa") phone = "whatsapp";
  }
  if (!phone && !email) phone = "whatsapp";
  return { phone, email };
}

function isExplicitSimulateMode(): boolean {
  const mode = (process.env.OTP_MODE || "").trim().toLowerCase();
  return mode === "simulate" || mode === "sim";
}

function canSendPhone(): boolean {
  return isSendchampLive() && !isExplicitSimulateMode();
}

function canSendEmail(): boolean {
  return isBrevoConfigured() && !isExplicitSimulateMode();
}

export function generateOtpCode(useFixedDevCode: boolean): string {
  if (useFixedDevCode) {
    const dev = (process.env.OTP_DEV_CODE || "123456").replace(/\D/g, "");
    return dev.padStart(TOKEN_LENGTH, "0").slice(0, TOKEN_LENGTH);
  }
  return String(randomInt(0, 1_000_000)).padStart(TOKEN_LENGTH, "0");
}

function normalizeEmail(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const email = raw.trim().toLowerCase();
  if (!email.includes("@") || email.length > 254) return null;
  return email;
}

function maskEmailForLog(email: string | null): string {
  if (!email) return "—";
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  return `${local.slice(0, 1)}***@${domain}`;
}

export type RequestOtpInput = {
  phone?: string;
  email?: string;
  /** Bound flow purpose — prevents cross-flow OTP replay. */
  purpose?: OtpPurpose;
  /** Override env OTP_CHANNELS for this request (e.g. "whatsapp", "sms", "email") */
  channels?: string;
  firstName?: string;
  /** Skip resend cooldown (initial login 2FA only; never client-controlled) */
  skipCooldown?: boolean;
};

/**
 * Request a purpose-bound OTP.
 * Phone channels → Sendchamp. Email channel → Brevo. Never mixed.
 */
export async function requestOtp(rawPhoneOrInput: string | RequestOtpInput) {
  const input: RequestOtpInput =
    typeof rawPhoneOrInput === "string"
      ? { phone: rawPhoneOrInput }
      : rawPhoneOrInput;

  const purpose: OtpPurpose = input.purpose || "login";
  const e164 = input.phone ? toE164(input.phone) : null;
  const local = input.phone ? toLocalPhone(input.phone) : null;
  const email = normalizeEmail(input.email);

  const { phone: phoneTransport, email: wantEmail } = parseChannels(
    input.channels
  );
  const wantPhone = Boolean(phoneTransport);

  if (wantPhone && (!e164 || !local)) {
    return { ok: false as const, error: "Enter a valid Nigerian phone number" };
  }
  if (wantEmail && !email) {
    if (wantPhone && e164) {
      // resolve later from user record
    } else if (!wantPhone) {
      return { ok: false as const, error: "Enter a valid email address" };
    }
  }

  let resolvedEmail = email;
  let firstName = input.firstName || "Customer";
  if (wantEmail && !resolvedEmail && e164) {
    const user = await prisma.user.findUnique({
      where: { phone: e164 },
      select: { email: true, name: true },
    });
    resolvedEmail = user?.email || null;
    if (user?.name) firstName = user.name.split(" ")[0] || firstName;
  }

  const sendPhone = wantPhone && Boolean(e164);
  const sendEmail = wantEmail && Boolean(resolvedEmail);

  if (!sendPhone && !sendEmail) {
    return {
      ok: false as const,
      error:
        wantEmail && !wantPhone
          ? "Enter a valid email address"
          : "Enter a valid Nigerian phone number",
    };
  }

  const destinationKey = e164 || resolvedEmail || "";
  const destinationFilters = [
    ...(sendPhone && e164 ? [{ phone: e164 }] : []),
    ...(sendEmail && resolvedEmail ? [{ email: resolvedEmail }] : []),
  ];

  const recent = await prisma.otpChallenge.findFirst({
    where: {
      purpose,
      OR: destinationFilters,
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent && !input.skipCooldown) {
    const elapsed = Date.now() - recent.createdAt.getTime();
    if (elapsed < RESEND_COOLDOWN_MS) {
      const cooldownSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      const seconds = `${cooldownSec} second${cooldownSec === 1 ? "" : "s"}`;
      return {
        ok: false as const,
        error: `Wait ${seconds} before requesting another code.`,
        cooldownSec,
      };
    }
  }

  const phoneLive = canSendPhone();
  const emailLive = canSendEmail();
  const explicitSim = isExplicitSimulateMode();
  const isProd = process.env.NODE_ENV === "production";

  if (isProd && explicitSim) {
    console.error(
      "[otp] OTP_MODE=simulate is not allowed in production. Set OTP_MODE=sendchamp."
    );
    return {
      ok: false as const,
      error: "Authentication is temporarily unavailable. Contact support.",
    };
  }

  const allowDevFallback =
    !isProd && process.env.OTP_EMAIL_DEV_FALLBACK === "1";

  const code = generateOtpCode(explicitSim);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  const codeHashPromise = bcrypt.hash(code, 8);

  let providerRef: string | null = null;
  const deliveredVia: string[] = [];
  let anyOk = false;

  console.info("[otp] delivery plan", {
    purpose,
    explicitSim,
    sendPhone,
    sendEmail,
    phoneLive,
    emailLive,
  });

  if (explicitSim) {
    console.info(
      `[DataGrid OTP simulate] purpose=${purpose} phone=${e164 ? `••••${e164.slice(-4)}` : "—"} email=${maskEmailForLog(resolvedEmail)} via=${phoneTransport || "—"} → ${code}`
    );
    if (sendPhone) deliveredVia.push(phoneTransport!);
    if (sendEmail) deliveredVia.push("email");
    anyOk = deliveredVia.length > 0;
  } else {
    const smsFallbackOn =
      (process.env.OTP_WHATSAPP_FALLBACK_SMS || "1") !== "0";

    const smsSend = (reason: string) =>
      sendchampSendOtp({
        channel: "sms",
        phone: e164!,
        token: code,
        tokenLength: TOKEN_LENGTH,
        expirationMinutes: OTP_TTL_MINUTES,
        firstName,
      }).then((sent) => {
        if (sent.ok) {
          console.warn(`[otp] SMS sent (${reason})`);
          return sent.result.reference;
        }
        console.error("[otp] SMS failed", sent.error);
        return null;
      });

    type PhoneDelivery = {
      ref: string | null;
      channels: string[];
      error: string | null;
    };

    const phoneDelivery = (async (): Promise<PhoneDelivery> => {
      if (!sendPhone || !e164 || !phoneTransport) {
        return { ref: null, channels: [], error: null };
      }
      if (!phoneLive) {
        console.error(
          "[otp] Phone OTP requested but Sendchamp is not configured"
        );
        return { ref: null, channels: [], error: null };
      }

      const channel = normalizeOtpChannel(phoneTransport) || "whatsapp";

      if (channel !== "whatsapp") {
        const sent = await sendchampSendOtp({
          channel,
          phone: e164,
          token: code,
          tokenLength: TOKEN_LENGTH,
          expirationMinutes: OTP_TTL_MINUTES,
          firstName,
        });
        if (sent.ok) {
          return { ref: sent.result.reference, channels: [channel], error: null };
        }
        console.error(`[otp] Sendchamp ${channel} failed`, sent.error);
        return { ref: null, channels: [], error: sent.error };
      }

      const REACHABILITY_TIMEOUT_MS = 800;
      let reachTimer: ReturnType<typeof setTimeout> | undefined;
      const reachTimeout = new Promise<boolean | null>((resolve) => {
        reachTimer = setTimeout(() => resolve(null), REACHABILITY_TIMEOUT_MS);
      });
      const reachPromise: Promise<boolean | null> = !smsFallbackOn
        ? Promise.resolve(true)
        : Promise.race([
            sendchampNumberHasWhatsapp(e164),
            reachTimeout,
          ]).finally(() => clearTimeout(reachTimer));

      const whatsappPromise = sendchampSendOtp({
        channel: "whatsapp",
        phone: e164,
        token: code,
        tokenLength: TOKEN_LENGTH,
        expirationMinutes: OTP_TTL_MINUTES,
        firstName,
      });

      const smsPromise = Promise.all([reachPromise, whatsappPromise]).then(
        async ([whatsappReachable, phoneSend]) => {
          if (phoneSend.ok && whatsappReachable === true) return null;
          if (!phoneSend.ok) {
            console.error("[otp] Sendchamp whatsapp failed", phoneSend.error);
            return smsSend("WhatsApp API failed");
          }
          return smsSend(
            whatsappReachable === false
              ? "number is not on WhatsApp"
              : "WhatsApp reachability unknown"
          );
        }
      );

      const [whatsappReachable, phoneSend, smsRef] = await Promise.all([
        reachPromise,
        whatsappPromise,
        smsPromise,
      ]);
      console.info("[otp] whatsapp reachability", {
        phone: `••••${e164.slice(-4)}`,
        whatsappReachable,
      });

      if (phoneSend.ok) {
        return {
          ref: phoneSend.result.reference,
          channels: smsRef ? ["whatsapp", "sms"] : ["whatsapp"],
          error: null,
        };
      }
      if (smsRef) return { ref: smsRef, channels: ["sms"], error: null };
      return { ref: null, channels: [], error: phoneSend.error };
    })();

    const emailDelivery = (async (): Promise<{
      channel: string | null;
      error: string | null;
    }> => {
      if (!sendEmail || !resolvedEmail) return { channel: null, error: null };

      const phoneHint = local
        ? `••••${local.slice(-4)}`
        : e164
          ? `••••${e164.slice(-4)}`
          : undefined;

      if (emailLive) {
        const emailSend = await sendBrevoOtpEmail({
          to: resolvedEmail,
          name: firstName,
          code,
          expiresInMinutes: OTP_TTL_MINUTES,
          phoneHint,
        });
        if (emailSend.ok) {
          console.info("[otp] Brevo email delivered", {
            to: maskEmailForLog(resolvedEmail),
          });
          return { channel: "email", error: null };
        }
        console.error("[otp] Brevo branded email failed", emailSend.error);
        if (allowDevFallback) {
          console.info(
            `[DataGrid OTP email fallback] ${maskEmailForLog(resolvedEmail)} → ${code}`
          );
          return { channel: "email-dev", error: null };
        }
        return {
          channel: null,
          error: "Could not send verification email. Please try again shortly.",
        };
      }

      if (allowDevFallback) {
        console.info(
          `[DataGrid OTP email fallback] ${maskEmailForLog(resolvedEmail)} → ${code}`
        );
        return { channel: "email-dev", error: null };
      }
      console.error("[otp] Email requested but Brevo is not configured");
      return {
        channel: null,
        error: "Email verification is temporarily unavailable. Try phone OTP instead.",
      };
    })();

    const [phoneResult, emailResult] = await Promise.all([
      phoneDelivery,
      emailDelivery,
    ]);

    if (phoneResult.channels.length > 0 && phoneResult.ref) {
      providerRef = phoneResult.ref;
      deliveredVia.push(...phoneResult.channels);
      anyOk = true;
    }
    if (emailResult.channel) {
      deliveredVia.push(emailResult.channel);
      anyOk = true;
    }

    if (!anyOk) {
      const onlyEmail = sendEmail && !sendPhone;
      return {
        ok: false as const,
        error:
          emailResult.error && sendEmail && resolvedEmail
            ? emailResult.error
            : onlyEmail
              ? "Could not send verification email. Try again shortly."
              : phoneTransport === "whatsapp"
                ? "Could not send WhatsApp code. Try again shortly."
                : "Could not send verification code. Try again shortly.",
      };
    }
  }

  const channelLabel = deliveredVia.join("+") || "whatsapp";
  const codeHash = await codeHashPromise;

  // Revoke any earlier unconsumed challenges for the same destination & purpose.
  await prisma.$transaction([
    prisma.otpChallenge.updateMany({
      where: {
        consumedAt: null,
        purpose,
        OR: destinationFilters,
      },
      data: { consumedAt: new Date() },
    }),
    prisma.otpChallenge.create({
      data: {
        phone: sendPhone && e164 ? e164 : "",
        email: sendEmail ? resolvedEmail : null,
        purpose,
        channel: channelLabel,
        providerRef,
        codeHash,
        expiresAt,
      },
    }),
  ]);

  return {
    ok: true as const,
    phone: e164 || destinationKey,
    phoneLocal: local || null,
    email: resolvedEmail,
    channels: deliveredVia,
    expiresInSec: OTP_TTL_SECONDS,
    expiresAt: expiresAt.toISOString(),
  };
}

/**
 * Verify a purpose-bound OTP atomically (no brute-force race, no concurrent replay,
 * no cross-channel OR matching, no cross-purpose replay).
 */
export async function verifyOtp(
  rawPhoneOrEmail: string,
  code: string,
  opts?: { email?: string; purpose?: OtpPurpose }
) {
  const purpose: OtpPurpose = opts?.purpose || "login";
  const explicitEmail = normalizeEmail(opts?.email);
  const e164 = explicitEmail ? null : toE164(rawPhoneOrEmail);
  const local = e164 ? toLocalPhone(e164) : null;
  const email = explicitEmail || (!e164 ? normalizeEmail(rawPhoneOrEmail) : null);

  if (!e164 && !email) {
    return { ok: false as const, error: "Invalid phone number or email" };
  }

  // Strictly match ONE exact destination field (never OR across phone & email).
  const destinationWhere = email ? { email } : { phone: e164! };

  const challenge = await prisma.otpChallenge.findFirst({
    where: {
      ...destinationWhere,
      purpose,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!challenge) {
    return { ok: false as const, error: "Code expired. Request a new one." };
  }

  // Atomically claim one attempt before validating the code (stops concurrent brute-force).
  const claimedAttempt = await prisma.otpChallenge.updateMany({
    where: {
      id: challenge.id,
      consumedAt: null,
      expiresAt: { gt: new Date() },
      attempts: { lt: MAX_ATTEMPTS },
    },
    data: { attempts: { increment: 1 } },
  });

  if (claimedAttempt.count !== 1) {
    return {
      ok: false as const,
      error: "Too many attempts. Request a new code.",
    };
  }

  const trimmed = code.trim();
  let match = false;

  if (challenge.providerRef && isSendchampLive()) {
    const confirmed = await sendchampConfirmOtp({
      reference: challenge.providerRef,
      code: trimmed,
    });
    if (confirmed.ok) {
      match = true;
    } else {
      match = await bcrypt.compare(trimmed, challenge.codeHash);
      if (!match) {
        return {
          ok: false as const,
          error:
            confirmed.error === "Incorrect code"
              ? "Incorrect code"
              : confirmed.error || "Incorrect code",
        };
      }
    }
  } else {
    match = await bcrypt.compare(trimmed, challenge.codeHash);
    if (!match) {
      return { ok: false as const, error: "Incorrect code" };
    }
  }

  // Atomically consume the challenge so concurrent replays cannot both succeed.
  const consumed = await prisma.otpChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  if (consumed.count !== 1) {
    return { ok: false as const, error: "Code already used. Request a new one." };
  }

  const phone = challenge.phone || e164 || "";
  const phoneLocal = phone ? toLocalPhone(phone) || "" : local || "";

  return {
    ok: true as const,
    phone,
    phoneLocal,
    email: challenge.email || email || null,
  };
}
