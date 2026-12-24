import {
  consumeSecurityAction,
  requireVerifiedSecurity,
} from "@/lib/auth/security-action";
import {
  markSessionLogin,
  openRouteSession,
  requireUser,
  revokeAllUserSessions,
} from "@/lib/auth/session";
import { issueMobileToken } from "@/lib/auth/mobile-token";
import { clearPinLocks } from "@/lib/auth/pin-lockout";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { prisma } from "@/lib/db";
import { hashPin, isValidPin } from "@/lib/auth/pin";
import { CacheKeys, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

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
  const session = await requireUser({ allowWithoutPin: true, withSecurity: true });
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
  await clearPinLocks(user.id);
  await invalidate([
    CacheKeys.userProfile(user.id),
    CacheKeys.appShell(user.id),
  ]);

  const isBearer = /^Bearer\s+dgm_/i.test(
    req.headers.get("authorization") || ""
  );
  let applyCookies: (<T extends Response>(response: T) => T) | null = null;
  let newToken: Awaited<ReturnType<typeof issueMobileToken>> | null = null;

  if (isChange) {
    await consumeSecurityAction(session, "pin_change");
    // Revoke all other web sessions & mobile Bearer tokens after PIN change,
    // then give the device that changed it a fresh session or token.
    await revokeAllUserSessions(user.id);
    if (isBearer) {
      newToken = await issueMobileToken({
        userId: user.id,
        userAgent: req.headers.get("user-agent"),
        ip: getClientIp(req),
      });
    } else {
      const opened = await openRouteSession(req);
      applyCookies = opened.applyCookies;
      markSessionLogin(opened.session, {
        userId: user.id,
        phone: user.phone,
        role: user.role,
        adminUsername: session.adminUsername,
        needsPinSetup: false,
      });
      await opened.session.save();
    }
  } else if (!isBearer) {
    const opened = await openRouteSession(req);
    applyCookies = opened.applyCookies;
    markSessionLogin(opened.session, {
      userId: user.id,
      phone: user.phone,
      role: user.role,
      adminUsername: session.adminUsername,
      needsPinSetup: false,
    });
    await opened.session.save();
  }

  const res = privateJson({
    ok: true,
    hasPin: true,
    changed: isChange,
    ...newToken,
  });
  return applyCookies ? applyCookies(res) : res;
}
