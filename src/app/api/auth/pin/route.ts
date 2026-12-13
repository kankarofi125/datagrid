import {
  consumeSecurityAction,
  requireVerifiedSecurity,
} from "@/lib/auth/security-action";
import {
  markSessionLogin,
  requireUser,
  revokeAllUserSessions,
} from "@/lib/auth/session";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { prisma } from "@/lib/db";
import { hashPin, isValidPin } from "@/lib/auth/pin";
import { CacheKeys, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";

/** GET — whether user has PIN set */
export async function GET() {
  const session = await requireUser({ allowWithoutPin: true });
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { pinHash: true },
  });
  return privateJson({ hasPin: Boolean(user?.pinHash) });
}

/**
 * POST — set or change PIN.
 * Rotating an existing PIN requires verified pin_change OTP, enforces lockout
 * if currentPin is provided, and revokes all other active web & mobile sessions.
 */
export async function POST(req: Request) {
  const session = await requireUser({ allowWithoutPin: true });
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const pin = String(body.pin || "");
  const currentPin = body.currentPin ? String(body.currentPin) : undefined;

  if (!isValidPin(pin)) {
    return privateJson(
      { error: "PIN must be exactly 4 digits" },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !user.isActive) {
    return privateJson({ error: "Not found" }, { status: 404 });
  }

  const isChange = Boolean(user.pinHash);

  if (isChange) {
    const gate = requireVerifiedSecurity(session, "pin_change");
    if (!gate.ok) {
      return privateJson(
        { error: gate.error, code: "OTP_REQUIRED" },
        { status: 403 }
      );
    }
    if (currentPin) {
      const check = await verifyTransactionPinWithLockout(
        user.id,
        currentPin,
        user.pinHash
      );
      if (!check.ok) {
        return privateJson(
          {
            error:
              check.code === "PIN_LOCKED"
                ? check.error
                : "Current PIN is incorrect",
            code: check.code,
            attemptsLeft: check.attemptsLeft,
            retryAfterSec: check.retryAfterSec,
          },
          { status: check.status }
        );
      }
    }
  }

  const pinHash = await hashPin(pin);
  await prisma.user.update({
    where: { id: user.id },
    data: { pinHash },
  });
  await invalidate([
    CacheKeys.userProfile(user.id),
    CacheKeys.appShell(user.id),
  ]);

  if (isChange) {
    await consumeSecurityAction(session, "pin_change");
    // Revoke all other web sessions & mobile Bearer tokens after PIN change,
    // then re-issue a fresh session ID for the active browser session.
    await revokeAllUserSessions(user.id);
    if (typeof session.save === "function" && session.sid) {
      markSessionLogin(session, {
        userId: user.id,
        phone: user.phone,
        role: user.role,
        adminUsername: session.adminUsername,
        needsPinSetup: false,
      });
      await session.save();
    }
  } else if (session.needsPinSetup) {
    delete session.needsPinSetup;
    await session.save();
  }

  return privateJson({
    ok: true,
    hasPin: true,
    changed: isChange,
  });
}
