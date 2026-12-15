import bcrypt from "bcryptjs";
import {
  isSameOriginRequest,
  markSessionLogin,
  openAdminRouteSession,
} from "@/lib/auth/session";
import {
  clearLoginFailures,
  getLoginLockStatus,
  recordLoginFailure,
} from "@/lib/auth/login-lockout";
import { prisma } from "@/lib/db";
import { ensureSuperAdminBootstrap } from "@/lib/admin";
import { CacheKeys, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

// Valid bcrypt hash used to equalize timing when username does not exist.
const DUMMY_BCRYPT_HASH =
  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

/**
 * Staff ERP login — username + password.
 * Constant-time failure path against username timing enumeration + IP & account lockouts.
 */
export async function POST(req: Request) {
  try {
    if (!isSameOriginRequest(req, { allowTrustedCustomerSubdomains: false })) {
      return privateJson({ error: "Forbidden" }, { status: 403 });
    }
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`admin-login:${ip}`, {
      limit: 15,
      windowSec: 300,
    });
    if (!rl.allowed) {
      return privateJson(
        { error: "Too many sign-in attempts. Try again shortly." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const username = String(body.username || "")
      .trim()
      .toLowerCase();
    const password = String(body.password || "");

    if (!username || !password) {
      return privateJson(
        { error: "Username and password required" },
        { status: 400 }
      );
    }

    if (username.length > 64 || password.length > 256) {
      return privateJson({ error: "Invalid credentials" }, { status: 401 });
    }

    const lockKey = username;
    const lock = await getLoginLockStatus("admin", lockKey);
    if (lock.locked) {
      return privateJson(
        {
          error: `Too many failed sign-in attempts. Try again in ${lock.retryAfterSec}s.`,
          code: "ADMIN_LOCKED",
          retryAfterSec: lock.retryAfterSec,
        },
        { status: 429 }
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        username: { equals: username, mode: "insensitive" },
        role: { in: ["ADMIN", "SUPER_ADMIN"] },
        isActive: true,
      },
    });

    // Always run bcrypt.compare to prevent username timing enumeration.
    const hashToCheck = user?.passwordHash || DUMMY_BCRYPT_HASH;
    const hashMatches = await bcrypt.compare(password, hashToCheck);
    const ok = Boolean(user?.passwordHash) && hashMatches;

    if (!ok || !user) {
      const fail = await recordLoginFailure("admin", lockKey);
      if (fail.locked) {
        return privateJson(
          {
            error: `Too many failed sign-in attempts. Try again in ${fail.retryAfterSec}s.`,
            code: "ADMIN_LOCKED",
            retryAfterSec: fail.retryAfterSec,
          },
          { status: 429 }
        );
      }
      return privateJson(
        {
          error: "Invalid credentials",
          attemptsLeft: fail.attemptsLeft,
        },
        { status: 401 }
      );
    }

    await clearLoginFailures("admin", lockKey);

    const effectiveRole = await ensureSuperAdminBootstrap(user.id, user.role);

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await prisma.auditLog
      .create({
        data: {
          actorId: user.id,
          action: "ADMIN_LOGIN",
          entityType: "User",
          entityId: user.id,
          ip,
          after: JSON.stringify({ username: user.username }),
        },
      })
      .catch(() => {});

    await invalidate(CacheKeys.appShell(user.id));

    const { session, applyCookies } = await openAdminRouteSession(req);
    markSessionLogin(session, {
      userId: user.id,
      phone: user.phone,
      role: effectiveRole,
      adminUsername: user.username || username,
      needsPinSetup: false,
    });
    await session.save();

    return applyCookies(
      privateJson({
        ok: true,
        user: {
          id: user.id,
          username: user.username,
          name: user.name,
          role: effectiveRole,
        },
      })
    );
  } catch (err) {
    console.error("[auth/admin/login]", err);
    return privateJson({ error: "Login failed" }, { status: 500 });
  }
}
