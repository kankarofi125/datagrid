import { NextResponse } from "next/server";
import { getIronSession } from "iron-session";
import { prisma } from "@/lib/db";
import { APP_HOME, forgetCookie, pathInCookies } from "@/lib/after-login";
import { arrivingAt } from "@/lib/arrival";
import { CacheKeys, invalidate } from "@/lib/cache";
import {
  GOOGLE_OAUTH_COOKIES,
  type GoogleLoginReason,
  type GoogleIdentity,
  exchangeGoogleCode,
  getGoogleConfig,
  secureStringEqual,
  verifyGoogleIdToken,
} from "@/lib/auth/google";
import {
  email2faLoginPath,
  startEmail2faChallenge,
} from "@/lib/auth/login-2fa";
import { PENDING_2FA_SESSION_MS } from "@/lib/auth/resolve-account-phone";
import { createOAuthHandoff } from "@/lib/auth/oauth-handoff";
import {
  getRequestHostFromRequest,
  getUserSessionOptions,
  isStaffRole,
  markSessionLogin,
  type SessionData,
} from "@/lib/auth/session";

export const runtime = "nodejs";

/**
 * Google OAuth callback.
 * Uses getIronSession(request, response) so session cookies stick on redirects.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const host = getRequestHostFromRequest(request);
  const userSessionOpts = getUserSessionOptions(host);
  const config = getGoogleConfig(request.url);
  if (!config) return loginRedirect(request, "config");

  const providerError = requestUrl.searchParams.get("error");
  if (providerError) {
    console.warn("[auth/google/callback] provider error", {
      error: providerError,
      description: requestUrl.searchParams.get("error_description"),
    });
    return loginRedirect(
      request,
      providerError === "access_denied" ? "cancelled" : "unavailable"
    );
  }

  const code = requestUrl.searchParams.get("code");
  const returnedState = requestUrl.searchParams.get("state");

  const cookieHeader = request.headers.get("cookie") || "";
  const cookieMap = parseCookieHeader(cookieHeader);
  const expectedState = cookieMap.get(GOOGLE_OAUTH_COOKIES.state);
  const nonce = cookieMap.get(GOOGLE_OAUTH_COOKIES.nonce);
  const codeVerifier = cookieMap.get(GOOGLE_OAUTH_COOKIES.verifier);
  const referral = cookieMap.get(GOOGLE_OAUTH_COOKIES.referral);

  if (
    !code ||
    !returnedState ||
    !expectedState ||
    !nonce ||
    !codeVerifier ||
    !secureStringEqual(returnedState, expectedState)
  ) {
    const hasCookies = Boolean(expectedState && nonce && codeVerifier);
    const reason: GoogleLoginReason =
      !code || !returnedState
        ? "invalid"
        : !hasCookies
          ? "expired"
          : "mismatch";
    console.warn("[auth/google/callback] request not verifiable", {
      reason,
      hasCode: Boolean(code),
      hasState: Boolean(returnedState),
      hasExpectedState: Boolean(expectedState),
      hasNonce: Boolean(nonce),
      hasVerifier: Boolean(codeVerifier),
      cookieNames: [...cookieMap.keys()].filter((k) =>
        k.startsWith("datagrid_google")
      ),
      host: requestUrl.host,
    });
    return loginRedirect(request, reason);
  }

  try {
    const idToken = await exchangeGoogleCode({
      config,
      code,
      codeVerifier,
    });
    // Web browser OAuth: requireNonce + single audience (original contract).
    const identity = await verifyGoogleIdToken({
      idToken,
      audience: config.clientId,
      nonce: nonce!,
      requireNonce: true,
    });

    console.info("[auth/google/callback] identity ok", {
      sub: identity.sub.slice(0, 8) + "…",
      email: identity.email.replace(/^(.).+(@.+)$/, "$1***$2"),
      host: requestUrl.host,
      redirectUri: config.redirectUri,
    });

    const bySub = await prisma.user.findUnique({
      where: { googleSub: identity.sub },
    });
    const byEmail =
      bySub ||
      (await prisma.user.findFirst({
        where: {
          email: { equals: identity.email, mode: "insensitive" },
        },
      }));

    if (byEmail) {
      if (isStaffRole(byEmail.role)) return loginRedirect(request, "unavailable");
      if (!byEmail.isActive) return loginRedirect(request, "suspended");

      if (byEmail.googleSub && byEmail.googleSub !== identity.sub) {
        console.warn(
          "[auth/google/callback] email owned by different googleSub"
        );
        return loginRedirect(request, "unavailable");
      }

      return await finishReturningGoogleUser(request, byEmail, identity);
    }

    // Brand-new Google identity → signup with email/name prefilled + phone proof
    const signupQs = new URLSearchParams({
      google: "1",
      email: identity.email,
    });
    if (identity.name) signupQs.set("name", identity.name);
    if (referral) signupQs.set("ref", referral);
    const response = NextResponse.redirect(
      new URL(`/signup?${signupQs.toString()}`, request.url),
      303
    );
    const session = await getIronSession<SessionData>(
      request,
      response,
      userSessionOpts
    );
    session.pendingGoogle = {
      sub: identity.sub,
      email: identity.email,
      name: identity.name,
      picture: identity.picture,
      referral,
      expiresAt: Date.now() + 20 * 60 * 1000,
    };
    session.isLoggedIn = false;
    delete session.userId;
    delete session.pendingLogin2fa;
    delete session.pendingSignup;
    // Clear PKCE first, then seal pendingGoogle (same append path as iron-session).
    clearOAuthCookies(response);
    await session.save();
    console.info("[auth/google/callback] new google → signup", {
      email: identity.email.replace(/^(.).+(@.+)$/, "$1***$2"),
    });
    return response;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown Google OAuth error";
    console.error("[auth/google/callback]", message, {
      host: requestUrl.host,
      hasCode: Boolean(code),
    });
    // Surface config-ish failures more clearly
    if (/audience|nonce|authorized presenter|config/i.test(message)) {
      return loginRedirect(request, "mismatch");
    }
    if (/expired/i.test(message)) {
      return loginRedirect(request, "expired");
    }
    return loginRedirect(request, "unavailable");
  }
}

async function finishReturningGoogleUser(
  request: Request,
  user: {
    id: string;
    phone: string;
    role: string;
    name: string | null;
    googleAvatar: string | null;
    googleSub: string | null;
    email: string | null;
    totpEnabled: boolean;
    isActive: boolean;
    pinHash: string | null;
  },
  identity: GoogleIdentity
) {
  const host = getRequestHostFromRequest(request);
  const userSessionOpts = getUserSessionOptions(host);
  const email = (user.email || identity.email).trim().toLowerCase();

  // --- Email 2FA required: defer linking googleSub/profile until 2FA succeeds ---
  if (user.totpEnabled && email) {
    const provisional = NextResponse.redirect(
      new URL("/login?google=2fa", request.url),
      303
    );
    const session = await getIronSession<SessionData>(
      request,
      provisional,
      userSessionOpts
    );

    const challenge = await startEmail2faChallenge(
      session,
      {
        id: user.id,
        phone: user.phone,
        email,
        name: user.name || identity.name || null,
        role: user.role,
        totpEnabled: true,
        googleSub: identity.sub,
      },
      {
        emailOverride: email,
        firstName:
          user.name?.split(" ")[0] ||
          identity.name?.split(" ")[0] ||
          "Customer",
        googleSub: identity.sub,
        googleAvatar: identity.picture || null,
        googleName: identity.name || null,
      }
    );

    if (!challenge.ok && !challenge.phoneFallback) {
      console.error("[auth/google/callback] 2FA start failed", challenge.error);
      return loginRedirect(request, "unavailable");
    }

    const emailHint =
      challenge.emailHint ||
      (() => {
        const [local, domain] = email.split("@");
        if (!domain) return "***";
        return local.length <= 2 ? `*@${domain}` : `${local[0]}***@${domain}`;
      })();

    const path = email2faLoginPath({
      emailHint,
      source: "google",
      emailFailed: !challenge.ok,
    });
    const response = NextResponse.redirect(new URL(path, request.url), 303);
    const session2 = await getIronSession<SessionData>(
      request,
      response,
      userSessionOpts
    );
    session2.isLoggedIn = false;
    delete session2.sid;
    delete session2.loginAt;
    delete session2.userId;
    delete session2.phone;
    delete session2.role;
    delete session2.adminUsername;
    delete session2.pendingGoogle;
    delete session2.pendingSecurity;
    const parked = session.pendingLogin2fa;
    session2.pendingLogin2fa = {
      userId: user.id,
      phone: (parked?.phone || user.phone).trim(),
      email: (parked?.email || email).trim().toLowerCase(),
      googleSub: parked?.googleSub || identity.sub,
      googleAvatar: identity.picture || undefined,
      googleName: identity.name || undefined,
      name: parked?.name || user.name || identity.name,
      role: parked?.role || user.role,
      resends: 0,
      expiresAt:
        parked?.expiresAt && parked.expiresAt > Date.now()
          ? parked.expiresAt
          : Date.now() + PENDING_2FA_SESSION_MS,
    };
    clearOAuthCookies(response);
    await session2.save();
    return response;
  }

  // Full login (no 2FA): safe to link googleSub & update profile.
  await prisma.user.update({
    where: { id: user.id },
    data: {
      googleSub: identity.sub,
      googleAvatar: identity.picture || user.googleAvatar,
      name: user.name || identity.name || null,
      email,
      lastLoginAt: new Date(),
    },
  });

  await invalidate(CacheKeys.appShell(user.id));
  const needsPin = !user.pinHash;
  const nextPath = needsPin
    ? "/login?setup=pin"
    : arrivingAt(pathInCookies(request.headers.get("cookie")) ?? APP_HOME);
  const response = NextResponse.redirect(
    new URL(
      `/api/auth/session/continue?next=${encodeURIComponent(nextPath)}`,
      request.url
    ),
    303
  );
  clearOAuthCookies(response);
  if (!needsPin) response.headers.append("set-cookie", forgetCookie());

  const session = await getIronSession<SessionData>(
    request,
    response,
    userSessionOpts
  );
  markSessionLogin(session, {
    userId: user.id,
    phone: user.phone,
    role: user.role,
    needsPinSetup: needsPin,
  });
  await session.save();

  // Strictly single-use opaque Redis-backed handoff code (60s TTL, atomically consumed).
  const handoff = await createOAuthHandoff({
    userId: user.id,
    phone: user.phone,
    role: user.role,
    needsPinSetup: needsPin,
  });
  if (handoff) {
    const dest = new URL(response.headers.get("location") || "/", request.url);
    dest.searchParams.set("handoff", handoff);
    response.headers.set("location", dest.toString());
  }

  console.info("[auth/google/callback] login ok", {
    userId: user.id,
    needsPin,
    nextPath,
  });
  return response;
}

function loginRedirect(request: Request, reason: GoogleLoginReason) {
  return clearOAuthCookies(
    NextResponse.redirect(
      new URL(`/login?google=${encodeURIComponent(reason)}`, request.url),
      303
    )
  );
}

/**
 * Expire OAuth PKCE cookies via headers.append only.
 * Mixing NextResponse.cookies.set with iron-session's append("set-cookie")
 * can wipe the session cookie in production.
 */
function clearOAuthCookies(response: NextResponse) {
  const secure = process.env.NODE_ENV === "production";
  for (const name of Object.values(GOOGLE_OAUTH_COOKIES)) {
    for (const path of ["/", "/api/auth/google/callback"] as const) {
      // Manual serialize — avoid mixing NextResponse.cookies.set with iron-session.
      const parts = [
        `${name}=`,
        "Path=" + path,
        "Max-Age=0",
        "HttpOnly",
        "SameSite=Lax",
      ];
      if (secure) parts.push("Secure");
      response.headers.append("set-cookie", parts.join("; "));
    }
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function parseCookieHeader(header: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      try {
        map.set(key, decodeURIComponent(value));
      } catch {
        map.set(key, value);
      }
    }
  }
  return map;
}
