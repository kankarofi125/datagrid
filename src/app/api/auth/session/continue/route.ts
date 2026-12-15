import { NextResponse } from "next/server";
import { getIronSession } from "iron-session";
import { consumeOAuthHandoff } from "@/lib/auth/oauth-handoff";
import {
  getRequestHostFromRequest,
  getSession,
  getUserSessionOptions,
  isLoggedInIdle,
  isStaffRole,
  markSessionLogin,
  safeInternalPath,
  type SessionData,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { resolveAppDestination, resolveAuthDestination } from "@/lib/domains";

export const runtime = "nodejs";

function buildRedirectTarget(path: string, request: Request, host: string): URL {
  const isAuthPath = path.startsWith("/login") || path.startsWith("/signup");
  const resolved = isAuthPath
    ? resolveAuthDestination(path, host)
    : resolveAppDestination(path, host);
  return resolved.startsWith("http")
    ? new URL(resolved)
    : new URL(resolved, request.url);
}

/**
 * Post-OAuth bounce: confirm the session cookie is readable, or establish it
 * from a strictly single-use Redis-backed `handoff` code (atomically burned on read).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const host = getRequestHostFromRequest(request);
  const userSessionOpts = getUserSessionOptions(host);
  const next = safeInternalPath(url.searchParams.get("next"), "/dashboard");
  const handoff = url.searchParams.get("handoff");

  let session = await getSession();

  if (
    (!session.isLoggedIn || !session.userId || isLoggedInIdle(session)) &&
    handoff
  ) {
    const data = await consumeOAuthHandoff(handoff);
    if (data?.userId && data.phone && data.role && !isStaffRole(data.role)) {
      const dbUser = await prisma.user.findUnique({
        where: { id: data.userId },
        select: {
          id: true,
          phone: true,
          role: true,
          isActive: true,
          pinHash: true,
        },
      });
      if (dbUser?.isActive && !isStaffRole(dbUser.role)) {
        const needsPin = !dbUser.pinHash;
        const destPath = needsPin ? "/login?setup=pin" : next;
        const response = NextResponse.redirect(
          buildRedirectTarget(destPath, request, host),
          303
        );
        const iron = await getIronSession<SessionData>(
          request,
          response,
          userSessionOpts
        );
        markSessionLogin(iron, {
          userId: dbUser.id,
          phone: dbUser.phone,
          role: dbUser.role,
          needsPinSetup: needsPin,
        });
        await iron.save();
        response.headers.set("Cache-Control", "private, no-store, max-age=0");
        return response;
      }
    }
  } else if (handoff) {
    // Burn unused handoff token even if the cookie already persisted.
    await consumeOAuthHandoff(handoff);
  }

  session = await getSession();

  if (
    !session.isLoggedIn ||
    !session.userId ||
    isStaffRole(session.role) ||
    isLoggedInIdle(session)
  ) {
    const res = NextResponse.redirect(
      buildRedirectTarget("/login?google=session", request, host),
      303
    );
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    return res;
  }

  const dest = session.needsPinSetup ? "/login?setup=pin" : next;
  const res = NextResponse.redirect(
    buildRedirectTarget(dest, request, host),
    303
  );
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  return res;
}
