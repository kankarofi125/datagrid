import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import {
  consumeSecurityAction,
  requireVerifiedSecurity,
} from "@/lib/auth/security-action";
import { requireUser } from "@/lib/auth/session";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { prisma } from "@/lib/db";
import { CacheKeys, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Disallow control characters, quotes, angle brackets, commas (prevents SMTP header injection).
const UNSAFE_NAME_CHARS = /[\u0000-\u001f\u007f"<>\\,;\r\n]/;

export async function GET() {
  const session = await requireUser({ allowWithoutPin: true });
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const [user, activeApiKeys] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        name: true,
        email: true,
        phoneLocal: true,
        phone: true,
        referralCode: true,
        kycTier: true,
        kycStatus: true,
        role: true,
        lifetimeVolume: true,
        pinHash: true,
        totpEnabled: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        _count: {
          select: {
            transactions: true,
            beneficiaries: true,
            schedules: true,
            referrals: true,
            tickets: true,
          },
        },
      },
    }),
    prisma.apiKey.count({ where: { userId: session.userId, revokedAt: null } }),
  ]);

  if (!user) {
    return privateJson({ error: "Not found" }, { status: 404 });
  }

  const hasPin = Boolean(user.pinHash);
  const completionParts = [
    Boolean(user.name),
    Boolean(user.email),
    hasPin,
    user.kycStatus === "APPROVED",
    user.totpEnabled,
  ];
  const completion = Math.round(
    (completionParts.filter(Boolean).length / completionParts.length) * 100
  );

  return privateJson({
    name: user.name,
    email: user.email,
    phoneLocal: user.phoneLocal,
    phone: user.phone,
    referralCode: user.referralCode,
    kycTier: user.kycTier,
    kycStatus: user.kycStatus,
    role: user.role,
    lifetimeVolume: Number(user.lifetimeVolume),
    hasPin,
    totpEnabled: user.totpEnabled,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt?.toISOString() || null,
    createdAt: user.createdAt.toISOString(),
    activeApiKeys,
    counts: {
      transactions: user._count.transactions,
      beneficiaries: user._count.beneficiaries,
      schedules: user._count.schedules,
      referrals: user._count.referrals,
      tickets: user._count.tickets,
    },
    completion,
  });
}

/**
 * PATCH profile.
 * - Name-only updates: validated against header-injection / control chars.
 * - Clearing existing email: requires transaction PIN step-up (prevents silent 2FA disable).
 * - Email add/change: requires verified security OTP for that email (and PIN when replacing an existing email).
 */
export async function PATCH(request: Request) {
  const session = await requireUser({ withSecurity: true });
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const nameRaw =
    body.name !== undefined ? String(body.name || "").trim() : undefined;
  const emailRaw =
    body.email !== undefined
      ? String(body.email || "").trim().toLowerCase()
      : undefined;
  const pin = String(body.pin || "");

  if (nameRaw !== undefined && nameRaw) {
    if (nameRaw.length < 2 || nameRaw.length > 70) {
      return privateJson(
        { error: "Name must be between 2 and 70 characters." },
        { status: 400 }
      );
    }
    if (UNSAFE_NAME_CHARS.test(nameRaw)) {
      return privateJson(
        { error: "Name contains unsupported characters." },
        { status: 400 }
      );
    }
  }
  if (
    emailRaw !== undefined &&
    emailRaw &&
    (emailRaw.length > 120 || !EMAIL_PATTERN.test(emailRaw))
  ) {
    return privateJson(
      { error: "Enter a valid email address." },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, email: true, name: true, pinHash: true, totpEnabled: true },
  });
  if (!existing) {
    return privateJson({ error: "Not found" }, { status: 404 });
  }

  const nextName = nameRaw !== undefined ? nameRaw || null : existing.name;
  const nextEmail =
    emailRaw !== undefined ? emailRaw || null : existing.email;

  const emailChanging =
    emailRaw !== undefined &&
    (nextEmail || "").toLowerCase() !== (existing.email || "").toLowerCase();

  // Removing an existing email requires PIN step-up (prevents stolen-session 2FA disable).
  if (emailChanging && !nextEmail && existing.email) {
    const pinCheck = await verifyTransactionPinWithLockout(
      existing.id,
      pin,
      existing.pinHash
    );
    if (!pinCheck.ok) {
      return privateJson(
        {
          error:
            pinCheck.code === "PIN_LOCKED" || pinCheck.code === "PIN_INVALID"
              ? pinCheck.error
              : "Enter your transaction PIN to remove your email address.",
          code: pinCheck.code,
          attemptsLeft: pinCheck.attemptsLeft,
          retryAfterSec: pinCheck.retryAfterSec,
        },
        { status: pinCheck.status }
      );
    }
  }

  if (emailChanging && nextEmail) {
    const gate = requireVerifiedSecurity(session, "email_change", {
      targetEmail: nextEmail,
    });
    if (!gate.ok) {
      return privateJson(
        { error: gate.error, code: "OTP_REQUIRED" },
        { status: 403 }
      );
    }
  }

  try {
    const data: {
      name?: string | null;
      email?: string | null;
      totpEnabled?: boolean;
    } = {};
    if (nameRaw !== undefined) data.name = nextName;
    if (emailRaw !== undefined) {
      data.email = nextEmail;
      if (!nextEmail) {
        data.totpEnabled = false;
      }
    }

    const user = await prisma.user.update({
      where: { id: session.userId },
      data,
      select: { name: true, email: true, totpEnabled: true },
    });

    if (emailChanging && nextEmail) {
      await consumeSecurityAction(session, "email_change");
    }

    await invalidate([
      CacheKeys.userProfile(session.userId),
      CacheKeys.dashboard(session.userId),
      CacheKeys.appShell(session.userId),
    ]);
    revalidatePath("/settings");
    revalidatePath("/(app)/settings", "page");

    return privateJson({ ok: true, user });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return privateJson(
        { error: "That email is already connected to another account." },
        { status: 409 }
      );
    }
    throw error;
  }
}
