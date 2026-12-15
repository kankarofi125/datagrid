import { after, NextResponse } from "next/server";
import {
  appendClearUserSessionCookies,
  getRequestHostFromRequest,
  isLoggedInIdle,
  isSameOriginRequest,
  isStaffRole,
  openRouteSession,
  revokeSessionId,
  safeInternalPath,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { resolveAppDestination, resolveAuthDestination } from "@/lib/domains";
import { privateJson } from "@/lib/http-cache";

export const runtime = "nodejs";

/**
 * Clear an expired/suspended customer login cookie (`dg_user_session`) and redirect to login.
 * Never touches `dg_admin_session`.
 */
export async function GET(request: Request) {
  const host = getRequestHostFromRequest(request);
  const { session, applyCookies } = await openRouteSession(request);
  let shouldDestroy = false;

  if (session.isLoggedIn && session.userId) {
    if (isLoggedInIdle(session) || isStaffRole(session.role)) {
      shouldDestroy = true;
    } else {
      const user = await prisma.user
        .findUnique({
          where: { id: session.userId },
          select: { isActive: true, role: true },
        })
        .catch(() => null);
      if (!user || !user.isActive || isStaffRole(user.role)) {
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
    const appTarget = resolveAppDestination("/dashboard", host);
    const appUrl = appTarget.startsWith("http")
      ? appTarget
      : new URL(appTarget, request.url);
    const res = NextResponse.redirect(appUrl, 303);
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

  const target = resolveAuthDestination(next, host);
  const redirectUrl = target.startsWith("http")
    ? target
    : new URL(target, request.url);
  const res = applyCookies(NextResponse.redirect(redirectUrl, 303));
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  appendClearUserSessionCookies(res, host);
  return res;
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return privateJson({ error: "Cross-origin request blocked" }, { status: 403 });
  }
  const host = getRequestHostFromRequest(request);
  const { session, applyCookies } = await openRouteSession(request);
  const sid = session.sid;
  session.destroy();
  if (sid) {
    after(async () => {
      await revokeSessionId(sid).catch(() => {});
    });
  }
  const res = applyCookies(privateJson({ ok: true, expired: true }));
  appendClearUserSessionCookies(res, host);
  return res;
}
