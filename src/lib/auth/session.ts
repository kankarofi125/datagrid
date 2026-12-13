import { randomBytes } from "crypto";
import {
  getIronSession,
  type IronSession,
  type SessionOptions,
} from "iron-session";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { getRedis } from "@/lib/redis";
import { revokeAllMobileTokens } from "@/lib/auth/mobile-token";

/** Idle timeout: log out after this much inactivity (sliding window). */
export const SESSION_IDLE_MS = 10 * 60 * 1000;
export const SESSION_IDLE_SEC = 10 * 60;
const REVOCATION_TTL_SEC = SESSION_IDLE_SEC + 120;

const localRevokedSids = new Map<string, number>();
const localUserRevokedBefore = new Map<string, number>();

function pruneMap(map: Map<string, number>, now: number) {
  if (map.size < 2000) return;
  for (const [k, exp] of map) {
    if (exp <= now) map.delete(k);
  }
}

export async function revokeSessionId(sid: string | undefined) {
  if (!sid) return;
  const exp = Date.now() + REVOCATION_TTL_SEC * 1000;
  pruneMap(localRevokedSids, Date.now());
  localRevokedSids.set(sid, exp);
  const redis = getRedis();
  if (redis) {
    await redis.set(`revoked-sid:${sid}`, "1", { ex: REVOCATION_TTL_SEC }).catch(() => {});
  }
}

/** Revoke all web cookie sessions and all mobile Bearer tokens for a user. */
export async function revokeAllUserSessions(userId: string) {
  const now = Date.now();
  pruneMap(localUserRevokedBefore, now);
  localUserRevokedBefore.set(userId, now);
  const redis = getRedis();
  if (redis) {
    await redis
      .set(`user-revoked-before:${userId}`, String(now), {
        ex: REVOCATION_TTL_SEC,
      })
      .catch(() => {});
  }
  await revokeAllMobileTokens(userId).catch(() => {});
}

async function isWebSessionRevoked(
  session: Pick<SessionData, "sid" | "userId" | "loginAt">
): Promise<boolean> {
  const now = Date.now();
  if (session.sid) {
    const localExp = localRevokedSids.get(session.sid);
    if (localExp && localExp > now) return true;
  }
  if (session.userId) {
    const localCutoff = localUserRevokedBefore.get(session.userId);
    const issuedAt = session.loginAt ?? 0;
    if (localCutoff && issuedAt < localCutoff) return true;
  }

  const redis = getRedis();
  if (!redis) return false;
  try {
    if (session.sid) {
      const hit = await redis.get<string>(`revoked-sid:${session.sid}`);
      if (hit) return true;
    }
    if (session.userId) {
      const cutoffRaw = await redis.get<string | number>(
        `user-revoked-before:${session.userId}`
      );
      const cutoff = Number(cutoffRaw || 0);
      const issuedAt = session.loginAt ?? 0;
      if (cutoff > 0 && issuedAt < cutoff) return true;
    }
  } catch {
    // Redis unavailable; rely on local check
  }
  return false;
}

function resolveSessionPassword(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (process.env.NODE_ENV === "production") {
    if (!secret || secret.length < 32) {
      throw new Error(
        "SESSION_SECRET must be set to a random string of at least 32 characters in production"
      );
    }
    if (secret.includes("change-in-prod") || secret.includes("datagrid-dev")) {
      throw new Error(
        "SESSION_SECRET must not use the development default in production"
      );
    }
    return secret;
  }
  return secret || "datagrid-dev-session-secret-change-in-prod-32b";
}

export type SessionData = {
  sid?: string;
  loginAt?: number;
  userId?: string;
  phone?: string;
  role?: string;
  pendingGoogle?: {
    sub: string;
    email: string;
    name?: string;
    picture?: string;
    referral?: string;
    expiresAt: number;
  };
  adminUsername?: string;
  pendingLogin2fa?: {
    userId: string;
    phone: string;
    email: string;
    googleSub?: string;
    googleAvatar?: string;
    googleName?: string;
    name?: string | null;
    role: string;
    resends?: number;
    expiresAt: number;
  };
  pendingSecurity?: {
    purpose: "pin_change" | "email_change" | "email_clear";
    userId: string;
    targetEmail?: string;
    destinationHint?: string;
    verified: boolean;
    expiresAt: number;
  };
  /** Multi-step create-account flow before a User row exists. */
  pendingSignup?: {
    name: string;
    email: string;
    phone: string;
    phoneLocal: string;
    referral?: string;
    phoneVerified: boolean;
    emailVerified: boolean;
    googleSub?: string;
    googleAvatar?: string;
    expiresAt: number;
  };
  needsPinSetup?: boolean;
  lastActivityAt?: number;
  isLoggedIn: boolean;
};

/** How long a multi-step signup may sit idle in session. */
export const PENDING_SIGNUP_MS = 20 * 60 * 1000;

export const sessionOptions: SessionOptions = {
  password: resolveSessionPassword(),
  cookieName: "datagrid_session",
  ttl: SESSION_IDLE_SEC,
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_IDLE_SEC,
  },
};

export async function getSession() {
  const cookieStore = await cookies();
  return getIronSession<SessionData>(cookieStore, sessionOptions);
}

/**
 * Open an iron-session bound to an explicit response cookie carrier so
 * Set-Cookie headers are always attached directly to the returned NextResponse
 * (matching the proven Google OAuth callback/continue pattern across all runtimes).
 */
export async function openRouteSession(req: Request) {
  const carrier = new Response();
  const session = await getIronSession<SessionData>(
    req,
    carrier,
    sessionOptions
  );

  function applyCookies<T extends Response>(response: T): T {
    const rawList =
      typeof carrier.headers.getSetCookie === "function"
        ? carrier.headers.getSetCookie()
        : carrier.headers.get("set-cookie")
          ? [carrier.headers.get("set-cookie")!]
          : [];
    const latestByName = new Map<string, string>();
    for (const value of rawList) {
      const eq = value.indexOf("=");
      const key = eq > 0 ? value.slice(0, eq).trim() : value;
      latestByName.set(key, value);
    }
    for (const value of latestByName.values()) {
      response.headers.append("set-cookie", value);
    }
    return response;
  }

  return { session, applyCookies };
}

/** Fail closed: a logged-in session without a valid numeric lastActivityAt is treated as idle. */
export function isLoggedInIdle(
  session: Pick<SessionData, "isLoggedIn" | "lastActivityAt">
): boolean {
  if (!session.isLoggedIn) return false;
  const last = session.lastActivityAt;
  if (typeof last !== "number" || !Number.isFinite(last) || last <= 0) {
    return true;
  }
  return Date.now() - last > SESSION_IDLE_MS;
}

export async function clearLoggedInSession(
  session: IronSession<SessionData>
) {
  if (session.sid) {
    await revokeSessionId(session.sid);
  }
  delete session.sid;
  delete session.loginAt;
  delete session.userId;
  delete session.phone;
  delete session.role;
  delete session.adminUsername;
  delete session.needsPinSetup;
  delete session.lastActivityAt;
  delete session.pendingLogin2fa;
  delete session.pendingSecurity;
  delete session.pendingSignup;
  delete session.pendingGoogle;
  session.isLoggedIn = false;
  await session.save();
}

/** Live pending signup or null if missing/expired. */
export function getLivePendingSignup(
  session: Pick<SessionData, "pendingSignup">
): NonNullable<SessionData["pendingSignup"]> | null {
  const p = session.pendingSignup;
  if (!p || p.expiresAt <= Date.now()) return null;
  return p;
}

export async function touchSessionActivity(
  session: IronSession<SessionData>
) {
  if (!session.isLoggedIn) return;
  session.lastActivityAt = Date.now();
  await session.save();
}

export type RequireUserOpts = {
  /** Allow session while user still must set a PIN (PIN setup APIs only). */
  allowWithoutPin?: boolean;
};

/**
 * Require active logged-in user. Re-checks revocation + isActive from DB.
 * Enforces PIN setup unless allowWithoutPin.
 */
export async function requireUser(opts: RequireUserOpts = {}) {
  const { resolveBearerAuth } = await import("@/lib/auth/mobile-token");
  const bearer = await resolveBearerAuth(opts);
  if (bearer) {
    if (bearer.needsPinSetup && !opts.allowWithoutPin) return null;
    return {
      userId: bearer.userId,
      phone: bearer.phone,
      role: bearer.role,
      isLoggedIn: true as const,
      needsPinSetup: bearer.needsPinSetup,
      save: async () => {},
      destroy: async () => {},
    } as unknown as Awaited<ReturnType<typeof getSession>>;
  }

  const session = await getSession();
  if (!session.isLoggedIn || !session.userId) return null;
  if (isLoggedInIdle(session) || (await isWebSessionRevoked(session))) {
    await clearLoggedInSession(session);
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      isActive: true,
      pinHash: true,
      role: true,
      phone: true,
    },
  });

  if (!user || !user.isActive) {
    await clearLoggedInSession(session);
    return null;
  }

  if (session.role !== user.role) {
    session.role = user.role;
  }
  if (session.phone !== user.phone) {
    session.phone = user.phone;
  }

  const needsPin = !user.pinHash || Boolean(session.needsPinSetup);
  if (needsPin && !opts.allowWithoutPin) {
    session.needsPinSetup = true;
    await session.save();
    return null;
  }

  if (!needsPin && session.needsPinSetup) {
    delete session.needsPinSetup;
  }

  await touchSessionActivity(session);
  return session;
}

export async function requireAdmin() {
  const session = await requireUser({ allowWithoutPin: true });
  if (!session) return null;
  if (!session.adminUsername) return null;
  if (session.role !== "ADMIN" && session.role !== "SUPER_ADMIN") return null;
  return session;
}

export function markSessionLogin(
  session: IronSession<SessionData>,
  data: {
    userId: string;
    phone: string;
    role: string;
    adminUsername?: string;
    needsPinSetup?: boolean;
  }
) {
  const now = Date.now();
  session.sid = randomBytes(16).toString("hex");
  session.loginAt = now;
  session.userId = data.userId;
  session.phone = data.phone;
  session.role = data.role;
  session.isLoggedIn = true;
  session.lastActivityAt = now;
  delete session.pendingSignup;
  delete session.pendingLogin2fa;
  delete session.pendingGoogle;
  delete session.pendingSecurity;
  if (data.adminUsername) session.adminUsername = data.adminUsername;
  else delete session.adminUsername;
  if (data.needsPinSetup) session.needsPinSetup = true;
  else delete session.needsPinSetup;
}

/** Verify same-origin browser request for CSRF-sensitive endpoints (e.g. One Tap / JSON auth). */
export function isSameOriginRequest(req: Request): boolean {
  const secFetchSite = (req.headers.get("sec-fetch-site") || "").toLowerCase();
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "same-site" && secFetchSite !== "none") {
    return false;
  }
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const reqUrl = new URL(req.url);
    const originUrl = new URL(origin);
    if (originUrl.origin === reqUrl.origin) return true;
    const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (configured && new URL(configured).origin === originUrl.origin) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Safe relative redirect path only (blocks //evil.com open redirects). */
export function safeInternalPath(
  raw: string | null | undefined,
  fallback: string
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const path = raw.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) {
    return fallback;
  }
  if (path.includes("://") || path.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(path)) return fallback;
  return path;
}
