import { completeGoogleWebLogin } from "@/lib/auth/google-web-login";
import {
  isLoggedInIdle,
  isSameOriginRequest,
  openRouteSession,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * Google One Tap / GIS credential endpoint.
 * Enforces same-origin + JSON Content-Type (Login CSRF defense) and rate limiting.
 */
export async function POST(request: Request) {
  try {
    if (!isSameOriginRequest(request)) {
      return privateJson(
        { error: "Cross-origin sign-in blocked", code: "CSRF_REJECTED" },
        { status: 403 }
      );
    }
    const ct = (request.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("application/json")) {
      return privateJson(
        { error: "Content-Type must be application/json", code: "INVALID_CT" },
        { status: 415 }
      );
    }

    const ip = getClientIp(request);
    const rl = await checkRateLimit(`google-onetap:${ip}`, {
      limit: 20,
      windowSec: 300,
    });
    if (!rl.allowed) {
      return privateJson(
        { error: "Too many sign-in attempts. Try again shortly.", code: "RATE_LIMITED" },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const credential = String(
      body.credential || body.idToken || body.token || ""
    ).trim();

    const { session, applyCookies } = await openRouteSession(request);

    // Only short-circuit if session is actively logged in, non-idle, and user is active.
    if (session.isLoggedIn && session.userId && !isLoggedInIdle(session)) {
      const existing = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { isActive: true, pinHash: true },
      });
      if (existing?.isActive) {
        return privateJson({
          ok: true,
          status: "logged_in",
          redirectTo: !existing.pinHash ? "/login?setup=pin" : "/dashboard",
        });
      }
    }

    const result = await completeGoogleWebLogin(session, credential);
    if (!result.ok) {
      return applyCookies(
        privateJson(
          { error: result.error, code: result.code },
          { status: result.statusCode }
        )
      );
    }

    return applyCookies(
      privateJson({
        ok: true,
        status: result.status,
        redirectTo: result.redirectTo,
        ...(result.status === "needs_signup"
          ? { email: result.email, name: result.name }
          : {}),
        ...(result.status === "needs_2fa"
          ? { emailHint: result.emailHint, emailFailed: result.emailFailed }
          : {}),
        ...(result.status === "logged_in"
          ? { needsPinSetup: result.needsPinSetup }
          : {}),
      })
    );
  } catch (err) {
    console.error(
      "[auth/google/one-tap]",
      err instanceof Error ? err.message : err
    );
    return privateJson(
      { error: "Google sign-in failed. Try again.", code: "UNAVAILABLE" },
      { status: 500 }
    );
  }
}
