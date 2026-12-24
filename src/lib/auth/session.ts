import { randomBytes } from "crypto";
import {
  getIronSession,
  type IronSession,
  type SessionOptions,
} from "iron-session";
import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/db";
import {
  getUserCookieDomain,
  isTrustedCustomerOrigin,
} from "@/lib/domains";
import { getRedis } from "@/lib/redis";
import { revokeAllMobileTokens } from "@/lib/auth/mobile-token";

/** Idle timeout: log out after this much inactivity (sliding window). */
export const SESSION_IDLE_MS = 10 * 60 * 1000;
export const SESSION_IDLE_SEC = 10 * 60;
const REVOCATION_TTL_SEC = SESSION_IDLE_SEC + 120;
/** For this long, a session that was ended is refused without touching its cookie. See requireUser. */
const JUST_ENDED_MS = 10_000;

/**
 * Strictly separated session cookies:
 * - Customer cookie (`dg_user_session`): scoped to `.datagrid-ng.com` in production
 *   so `auth.datagrid-ng.com`, `www.datagrid-ng.com`, and `api.datagrid-ng.com` share
 *   seamless customer authentication.
 * - Admin cookie (`dg_admin_session`): ALWAYS host-only (never sets `Domain=`) so it
 *   is bound exclusively to `admin.datagrid-ng.com` and never exposed to customer/API hosts.
 */
export const USER_SESSION_COOKIE = "dg_user_session";
export const ADMIN_SESSION_COOKIE = "dg_admin_session";
export const LEGACY_SESSION_COOKIE = "datagrid_session";

const localRevokedSids = new Map<string, number>();
const localUserRevokedBefore = new Map<string, number>();

export function isStaffRole(role: string | null | undefined): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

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
    await redis
      .set(`revoked-sid:${sid}`, "1", { ex: REVOCATION_TTL_SEC })
      .catch(() => {});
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

/** When this session was ended, in ms since 1970 (0 when that is not known). Null while it is good. */
async function sessionEndedAt(
  session: Pick<SessionData, "sid" | "userId" | "loginAt">
): Promise<number | null> {
  const now = Date.now();
  if (session.sid) {
    const localExp = localRevokedSids.get(session.sid);
    if (localExp && localExp > now) return 0;
  }
  if (session.userId) {
    const localCutoff = localUserRevokedBefore.get(session.userId);
    const issuedAt = session.loginAt ?? 0;
    if (localCutoff && issuedAt < localCutoff) return localCutoff;
  }

  const redis = getRedis();
  if (!redis) return null;
  try {
    if (session.sid) {
      const hit = await redis.get<string>(`revoked-sid:${session.sid}`);
      if (hit) return 0;
    }
    if (session.userId) {
      const cutoffRaw = await redis.get<string | number>(
        `user-revoked-before:${session.userId}`
      );
      const cutoff = Number(cutoffRaw || 0);
      const issuedAt = session.loginAt ?? 0;
      if (cutoff > 0 && issuedAt < cutoff) return cutoff;
    }
  } catch {
    // Redis unavailable; rely on local check
  }
  return null;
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
    /** A PIN reset: the phone is proven, the email is still to come. */
    resetPin?: boolean;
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
    /** The email code could not be sent: there is nothing to type in yet. */
    emailUnsent?: boolean;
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

const SESSION_PASSWORD = resolveSessionPassword();
const IS_PROD = process.env.NODE_ENV === "production";

export function getRequestHostFromRequest(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-host");
  if (forwarded) return forwarded;
  const host = req.headers.get("host");
  if (host) return host;
  try {
    return new URL(req.url).host;
  } catch {
    return "";
  }
}

export async function getRequestHostFromHeaders(): Promise<string> {
  try {
    const h = await headers();
    return h.get("x-forwarded-host") || h.get("host") || "";
  } catch {
    return "";
  }
}

export function getUserSessionOptions(host?: string | null): SessionOptions {
  const domain = getUserCookieDomain(host);
  return {
    password: SESSION_PASSWORD,
    cookieName: USER_SESSION_COOKIE,
    ttl: SESSION_IDLE_SEC,
    cookieOptions: {
      secure: IS_PROD,
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_IDLE_SEC,
      ...(domain ? { domain } : {}),
    },
  };
}

/** Host-only admin session cookie options — NEVER sets `Domain`. */
export const adminSessionOptions: SessionOptions = {
  password: SESSION_PASSWORD,
  cookieName: ADMIN_SESSION_COOKIE,
  ttl: SESSION_IDLE_SEC,
  cookieOptions: {
    secure: IS_PROD,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_IDLE_SEC,
  },
};

function formatExpiredCookie(name: string, domain?: string): string {
  const parts = [
    `${name}=`,
    "Path=/",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (domain) parts.push(`Domain=${domain}`);
  if (IS_PROD) parts.push("Secure");
  return parts.join("; ");
}

/** Append explicit expired Set-Cookie headers for customer logout/expiry. */
export function appendClearUserSessionCookies(
  response: Response,
  host?: string | null
) {
  const domain = getUserCookieDomain(host);
  response.headers.append("set-cookie", formatExpiredCookie(USER_SESSION_COOKIE));
  if (domain) {
    response.headers.append(
      "set-cookie",
      formatExpiredCookie(USER_SESSION_COOKIE, domain)
    );
  }
  // Clean up any pre-migration cookie without touching dg_admin_session.
  response.headers.append(
    "set-cookie",
    formatExpiredCookie(LEGACY_SESSION_COOKIE)
  );
  if (domain) {
    response.headers.append(
      "set-cookie",
      formatExpiredCookie(LEGACY_SESSION_COOKIE, domain)
    );
  }
}

/** Append explicit expired Set-Cookie headers for admin logout/expiry only. */
export function appendClearAdminSessionCookies(response: Response) {
  response.headers.append(
    "set-cookie",
    formatExpiredCookie(ADMIN_SESSION_COOKIE)
  );
  // Also clear legacy cookie host-only on admin host so no stale pre-split cookie lingers.
  response.headers.append(
    "set-cookie",
    formatExpiredCookie(LEGACY_SESSION_COOKIE)
  );
}

/** Read/write customer session (`dg_user_session`) in RSC or Route Handlers. */
export async function getSession() {
  const [cookieStore, host] = await Promise.all([
    cookies(),
    getRequestHostFromHeaders(),
  ]);
  return getIronSession<SessionData>(cookieStore, getUserSessionOptions(host));
}

/** Read/write isolated admin session (`dg_admin_session`) in RSC or Route Handlers. */
export async function getAdminSession() {
  const cookieStore = await cookies();
  return getIronSession<SessionData>(cookieStore, adminSessionOptions);
}

async function openCarrierSession(req: Request, options: SessionOptions) {
  const carrier = new Response();
  const session = await getIronSession<SessionData>(req, carrier, options);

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

/**
 * Open customer `dg_user_session` bound to an explicit response cookie carrier so
 * Set-Cookie headers are always attached directly to the returned NextResponse.
 */
export async function openRouteSession(req: Request) {
  const host = getRequestHostFromRequest(req);
  return openCarrierSession(req, getUserSessionOptions(host));
}

/**
 * Open isolated host-only `dg_admin_session` bound to an explicit response carrier.
 * Never reads or mutates `dg_user_session`.
 */
export async function openAdminRouteSession(req: Request) {
  return openCarrierSession(req, adminSessionOptions);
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
  /** Needs `pendingSecurity`: the routes that change a PIN or an email. */
  withSecurity?: boolean;
};

/**
 * Require active logged-in CUSTOMER/AGENT user.
 * Strictly isolated from admin: rejects ADMIN/SUPER_ADMIN accounts and ignores `dg_admin_session`.
 */
export async function requireUser(opts: RequireUserOpts = {}) {
  const { resolveBearerAuth } = await import("@/lib/auth/mobile-token");
  const bearer = await resolveBearerAuth(opts);
  if (bearer) {
    if (isStaffRole(bearer.role)) return null;
    if (bearer.needsPinSetup && !opts.allowWithoutPin) return null;
    const token = opts.withSecurity ? bearer.mobileToken : undefined;
    const { readMobileSecurity, saveMobileSecurity } = await import("@/lib/auth/mobile-security");
    const session = {
      userId: bearer.userId,
      phone: bearer.phone,
      role: bearer.role,
      isLoggedIn: true as const,
      needsPinSetup: bearer.needsPinSetup,
      pendingSecurity: token ? await readMobileSecurity(token) : undefined,
      save: async () => {
        if (token) await saveMobileSecurity(token, session.pendingSecurity);
      },
      destroy: async () => {},
    };
    return session as unknown as Awaited<ReturnType<typeof getSession>>;
  }

  const session = await getSession();
  if (!session.isLoggedIn || !session.userId) return null;
  if (session.adminUsername || isStaffRole(session.role)) {
    await clearLoggedInSession(session);
    return null;
  }
  if (isLoggedInIdle(session)) {
    await clearLoggedInSession(session);
    return null;
  }
  const endedAt = await sessionEndedAt(session);
  if (endedAt !== null) {
    // A changed PIN ends every session and gives that browser a new one. A background
    // request that left with the old one must not wipe the new one with its answer.
    if (Date.now() - endedAt > JUST_ENDED_MS) await clearLoggedInSession(session);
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

  if (!user || !user.isActive || isStaffRole(user.role)) {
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

/**
 * Require active logged-in ADMIN / SUPER_ADMIN via the isolated host-only
 * `dg_admin_session` cookie. Never accepts customer sessions or mobile tokens.
 */
export async function requireAdmin() {
  const session = await getAdminSession();
  if (!session.isLoggedIn || !session.userId || !session.adminUsername) {
    return null;
  }
  if (!isStaffRole(session.role)) {
    return null;
  }
  if (isLoggedInIdle(session) || (await sessionEndedAt(session)) !== null) {
    await clearLoggedInSession(session);
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      isActive: true,
      role: true,
      phone: true,
      username: true,
    },
  });

  if (!user || !user.isActive || !isStaffRole(user.role)) {
    await clearLoggedInSession(session);
    return null;
  }

  if (session.role !== user.role) {
    session.role = user.role;
  }
  if (user.username && session.adminUsername !== user.username) {
    session.adminUsername = user.username;
  }

  await touchSessionActivity(session);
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

/**
 * Verify same-origin (or trusted DataGrid customer subdomain) browser request
 * for CSRF-sensitive JSON endpoints.
 * Admin endpoints pass `allowTrustedCustomerSubdomains: false` for strict single-origin lock.
 */
export function isSameOriginRequest(
  req: Request,
  opts: { allowTrustedCustomerSubdomains?: boolean } = {}
): boolean {
  const allowTrusted = opts.allowTrustedCustomerSubdomains ?? true;
  const secFetchSite = (req.headers.get("sec-fetch-site") || "").toLowerCase();
  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "same-site" &&
    secFetchSite !== "none"
  ) {
    return false;
  }
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const reqUrl = new URL(req.url);
    const originUrl = new URL(origin);
    if (originUrl.origin === reqUrl.origin) return true;

    const fwdHost = req.headers.get("x-forwarded-host") || req.headers.get("host");
    const fwdProto =
      req.headers.get("x-forwarded-proto") || reqUrl.protocol.replace(":", "");
    if (fwdHost && `${fwdProto}://${fwdHost.split(",")[0]?.trim()}` === originUrl.origin) {
      return true;
    }

    if (allowTrusted && isTrustedCustomerOrigin(originUrl.origin)) {
      return true;
    }

    const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (
      allowTrusted &&
      configured &&
      new URL(configured).origin === originUrl.origin
    ) {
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
