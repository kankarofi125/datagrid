import { after, NextResponse } from "next/server";
import {
  isLoggedInIdle,
  isSameOriginRequest,
  openRouteSession,
  revokeSessionId,
  safeInternalPath,
  sessionOptions,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";

export const runtime = "nodejs";

/**
 * Clear an expired/suspended login cookie and redirect to login.
 * GET verifies that the session is actually idle or user inactive (mitigating
 * cross-site GET Logout CSRF against active sessions).
 */
export async function GET(request: Request) {
  const { session, applyCookies } = await openRouteSession(request);
  let shouldDestroy = false;

  if (session.isLoggedIn && session.userId) {
    if (isLoggedInIdle(session)) {
      shouldDestroy = true;
    } else {
      const user = await prisma.user
        .findUnique({
          where: { id: session.userId },
          select: { isActive: true },
        })
        .catch(() => null);
      if (!user || !user.isActive) {
        shouldDestroy = true;
      }
    }
  } else {
    shouldDestroy = true;
  }

  const url = new URL(request.url);
  const next = safeInternalPath(
    url.searchParams.get("next"),
    "/login?session=expired"
  );

  if (!shouldDestroy) {
    const res = NextResponse.redirect(new URL("/dashboard", request.url), 303);
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    return res;
  }

  const sid = session.sid;
  session.destroy();
  if (sid) {
    after(async () => {
      await revokeSessionId(sid).catch(() => {});
    });
  }

  const res = applyCookies(NextResponse.redirect(new URL(next, request.url), 303));
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  const secureAttr = sessionOptions.cookieOptions?.secure ? "; Secure" : "";
  res.headers.set(
    "set-cookie",
    `${sessionOptions.cookieName}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; HttpOnly; SameSite=Lax${secureAttr}`
  );
  return res;
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return privateJson({ error: "Cross-origin request blocked" }, { status: 403 });
  }
  const { session, applyCookies } = await openRouteSession(request);
  const sid = session.sid;
  session.destroy();
  if (sid) {
    after(async () => {
      await revokeSessionId(sid).catch(() => {});
    });
  }
  const res = applyCookies(privateJson({ ok: true, expired: true }));
  const secureAttr = sessionOptions.cookieOptions?.secure ? "; Secure" : "";
  res.headers.set(
    "set-cookie",
    `${sessionOptions.cookieName}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; HttpOnly; SameSite=Lax${secureAttr}`
  );
  return res;
}
