import { Prisma } from "@prisma/client";
import { requestOtp } from "@/lib/auth/otp";
import {
  maskDestination,
  parkSecurityOtp,
  type SecurityPurpose,
} from "@/lib/auth/security-action";
import { requireUser } from "@/lib/auth/session";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { checkRateLimit } from "@/lib/rate-limit";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Start purpose-bound OTP for a security action:
 * - pin_change   → WhatsApp (SMS fallback) to account phone
 * - email_change → Brevo email to the *new* address (requires transaction PIN if replacing existing email)
 */
export async function POST(req: Request) {
  const session = await requireUser({ withSecurity: true });
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`sec-otp:${session.userId}`, {
    limit: 6,
    windowSec: 600,
  });
  if (!rl.allowed) {
    return privateJson(
      {
        error: "Too many security code requests. Try again later.",
        cooldownSec: rl.retryAfterSec,
      },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const purpose = String(body.purpose || "") as SecurityPurpose;

  if (purpose !== "pin_change" && purpose !== "email_change") {
    return privateJson({ error: "Invalid security purpose" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      phone: true,
      phoneLocal: true,
      email: true,
      name: true,
      pinHash: true,
      isActive: true,
    },
  });

  if (!user?.isActive) {
    return privateJson({ error: "Account not available" }, { status: 403 });
  }

  const firstName = user.name?.split(" ")[0] || "Customer";

  if (purpose === "pin_change") {
    if (!user.phone) {
      return privateJson(
        { error: "No phone on this account. Contact support." },
        { status: 400 }
      );
    }

    const otp = await requestOtp({
      phone: user.phone,
      purpose: "pin_change",
      channels: "whatsapp",
      firstName,
      skipCooldown: false,
    });

    if (!otp.ok) {
      return privateJson(
        {
          error: otp.error || "Could not send verification code",
          cooldownSec: "cooldownSec" in otp ? otp.cooldownSec : undefined,
        },
        { status: 400 }
      );
    }

    const hint = maskDestination(user.phoneLocal || user.phone, "phone");
    await parkSecurityOtp(session, {
      purpose: "pin_change",
      userId: user.id,
      destinationHint: hint,
    });

    return privateJson({
      ok: true,
      purpose,
      channel: otp.channels?.[0] || "whatsapp",
      channels: otp.channels,
      destinationHint: hint,
      expiresInSec: otp.expiresInSec ?? 120,
      message: `Code sent via ${
        otp.channels?.includes("sms") ? "SMS" : "WhatsApp"
      } to ${hint}`,
    });
  }

  // email_change — prove ownership of the new inbox + PIN step-up when replacing existing email
  const targetEmail = String(body.email || "").trim().toLowerCase();
  if (!targetEmail || !EMAIL_PATTERN.test(targetEmail) || targetEmail.length > 120) {
    return privateJson(
      { error: "Enter a valid email address" },
      { status: 400 }
    );
  }

  if (user.email && user.email.toLowerCase() === targetEmail) {
    return privateJson(
      { error: "That email is already on your account" },
      { status: 400 }
    );
  }

  // Replacing an existing email (which may back 2FA/Google login) requires PIN step-up.
  if (user.email && user.pinHash && body.resend !== true) {
    const pin = String(body.pin || "");
    const pinCheck = await verifyTransactionPinWithLockout(
      user.id,
      pin,
      user.pinHash
    );
    if (!pinCheck.ok) {
      return privateJson(
        {
          error:
            pinCheck.code === "PIN_LOCKED" || pinCheck.code === "PIN_INVALID"
              ? pinCheck.error
              : "Enter your transaction PIN to change your email address.",
          code: pinCheck.code,
          attemptsLeft: pinCheck.attemptsLeft,
          retryAfterSec: pinCheck.retryAfterSec,
        },
        { status: pinCheck.status }
      );
    }
  } else if (body.resend === true) {
    // Only permit resend if an active email_change challenge for the exact targetEmail is already parked.
    const existingPending = session.pendingSecurity;
    if (
      !existingPending ||
      existingPending.purpose !== "email_change" ||
      existingPending.userId !== user.id ||
      existingPending.targetEmail !== targetEmail ||
      existingPending.expiresAt <= Date.now()
    ) {
      return privateJson(
        { error: "Verification expired. Start again.", code: "SECURITY_EXPIRED" },
        { status: 401 }
      );
    }
  }

  const taken = await prisma.user.findFirst({
    where: {
      email: { equals: targetEmail, mode: "insensitive" },
      NOT: { id: user.id },
    },
    select: { id: true },
  });
  if (taken) {
    return privateJson(
      { error: "That email is already connected to another account" },
      { status: 409 }
    );
  }

  try {
    const otp = await requestOtp({
      email: targetEmail,
      purpose: "email_change",
      channels: "email",
      firstName,
      skipCooldown: false,
    });

    if (!otp.ok) {
      return privateJson(
        {
          error: otp.error || "Could not send verification email",
          cooldownSec: "cooldownSec" in otp ? otp.cooldownSec : undefined,
        },
        { status: 400 }
      );
    }

    const hint = maskDestination(targetEmail, "email");
    await parkSecurityOtp(session, {
      purpose: "email_change",
      userId: user.id,
      targetEmail,
      destinationHint: hint,
    });

    return privateJson({
      ok: true,
      purpose,
      channel: "email",
      channels: otp.channels,
      destinationHint: hint,
      targetEmail,
      expiresInSec: otp.expiresInSec ?? 120,
      message: `Code sent to ${hint}`,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return privateJson(
        { error: "That email is already connected to another account" },
        { status: 409 }
      );
    }
    throw error;
  }
}
