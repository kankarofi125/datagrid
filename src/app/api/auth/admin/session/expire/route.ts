import { after, NextResponse } from "next/server";
import {
  appendClearAdminSessionCookies,
  getRequestHostFromRequest,
  isLoggedInIdle,
  isSameOriginRequest,
  isStaffRole,
  openAdminRouteSession,
  revokeSessionId,
  safeInternalPath,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { resolveAdminHomePath, resolveAdminLoginPath } from "@/lib/domains";
import { privateJson } from "@/lib/http-cache";

export const runtime = "nodejs";

/**
 * Isolated idle/inactive expiry handler for `dg_admin_session` ONLY.
 * Never reads or clears the customer `dg_user_session` cookie.
 */
export async function GET(request: Request) {
  const host = getRequestHostFromRequest(request);
  const { session, applyCookies } = await openAdminRouteSession(request);
  let shouldDestroy = false;

  if (session.isLoggedIn && session.userId && session.adminUsername) {
    if (isLoggedInIdle(session)) {
      shouldDestroy = true;
    } else {
      const user = await prisma.user
        .findUnique({
          where: { id: session.userId },
          select: { isActive: true, role: true },
        })
        .catch(() => null);
      if (!user || !user.isActive || !isStaffRole(user.role)) {
        shouldDestroy = true;
      }
    }
  } else {
    shouldDestroy = true;
  }

  const url = new URL(request.url);
  const defaultLogin = resolveAdminLoginPath(host, "session=expired");
  const next = safeInternalPath(url.searchParams.get("next"), defaultLogin);

  if (!shouldDestroy) {
    const res = NextResponse.redirect(
      new URL(resolveAdminHomePath(host), request.url),
      303
    );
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
  appendClearAdminSessionCookies(res);
  return res;
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request, { allowTrustedCustomerSubdomains: false })) {
    return privateJson({ error: "Cross-origin request blocked" }, { status: 403 });
  }
  const { session, applyCookies } = await openAdminRouteSession(request);
  const sid = session.sid;
  session.destroy();
  if (sid) {
    after(async () => {
      await revokeSessionId(sid).catch(() => {});
    });
  }
  const res = applyCookies(privateJson({ ok: true, expired: true }));
  appendClearAdminSessionCookies(res);
  return res;
}
