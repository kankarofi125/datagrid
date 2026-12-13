import { NextResponse } from "next/server";
import { getIronSession } from "iron-session";
import { consumeOAuthHandoff } from "@/lib/auth/oauth-handoff";
import {
  getSession,
  isLoggedInIdle,
  markSessionLogin,
  safeInternalPath,
  sessionOptions,
  type SessionData,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Post-OAuth bounce: confirm the session cookie is readable, or establish it
 * from a strictly single-use Redis-backed `handoff` code (atomically burned on read).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeInternalPath(url.searchParams.get("next"), "/dashboard");
  const handoff = url.searchParams.get("handoff");

  let session = await getSession();

  if ((!session.isLoggedIn || !session.userId || isLoggedInIdle(session)) && handoff) {
    const data = await consumeOAuthHandoff(handoff);
    if (data?.userId && data.phone && data.role) {
      const dbUser = await prisma.user.findUnique({
        where: { id: data.userId },
        select: { id: true, phone: true, role: true, isActive: true, pinHash: true },
      });
      if (dbUser?.isActive) {
        const needsPin = !dbUser.pinHash;
        const destPath = needsPin ? "/login?setup=pin" : next;
        const response = NextResponse.redirect(
          new URL(destPath, request.url),
          303
        );
        const iron = await getIronSession<SessionData>(
          request,
          response,
          sessionOptions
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

  if (!session.isLoggedIn || !session.userId || isLoggedInIdle(session)) {
    const res = NextResponse.redirect(
      new URL("/login?google=session", request.url),
      303
    );
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    return res;
  }

  const dest = session.needsPinSetup ? "/login?setup=pin" : next;
  const res = NextResponse.redirect(new URL(dest, request.url), 303);
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  return res;
}
