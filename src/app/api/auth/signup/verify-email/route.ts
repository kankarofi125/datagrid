import { headers } from "next/headers";
import { verifyOtp } from "@/lib/auth/otp";
import {
  getLivePendingSignup,
  markSessionLogin,
  openRouteSession,
} from "@/lib/auth/session";
import { createUserFromSignup } from "@/lib/auth/signup";
import { issueMobileToken } from "@/lib/auth/mobile-token";
import { CacheKeys, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";

export const runtime = "nodejs";

/**
 * Confirm email OTP (or accept already-verified email), create User, open session.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const code = String(body.code || "");
    const skipEmail = body.skipEmail === true;
    const { session, applyCookies } = await openRouteSession(req);
    const pending = getLivePendingSignup(session);

    if (!pending) {
      delete session.pendingSignup;
      await session.save();
      return applyCookies(
        privateJson(
          {
            error: "Signup session expired. Start again.",
            code: "SIGNUP_EXPIRED",
          },
          { status: 401 }
        )
      );
    }

    if (!pending.phoneVerified) {
      return privateJson(
        {
          error: "Verify your phone first.",
          code: "PHONE_REQUIRED",
        },
        { status: 400 }
      );
    }

    if (!pending.emailVerified) {
      if (skipEmail) {
        return privateJson(
          { error: "Email verification is required.", code: "EMAIL_REQUIRED" },
          { status: 400 }
        );
      }
      const result = await verifyOtp(pending.email, code, {
        email: pending.email,
        purpose: "signup_email",
      });
      if (!result.ok) {
        return privateJson({ error: result.error }, { status: 400 });
      }
    }

    const created = await createUserFromSignup({
      ...pending,
      phoneVerified: true,
      emailVerified: true,
    });

    if (!created.ok) {
      return privateJson(
        { error: created.error, code: created.code },
        { status: 409 }
      );
    }

    const user = created.user;
    await invalidate(CacheKeys.appShell(user.id));
    delete session.pendingSignup;
    delete session.pendingGoogle;
    delete session.pendingLogin2fa;
    markSessionLogin(session, {
      userId: user.id,
      phone: user.phone,
      role: user.role,
      needsPinSetup: true,
    });
    await session.save();

    // Flutter / native clients get a bearer token (no cookie jar required).
    const h = await headers();
    const client = (h.get("x-client") || "").toLowerCase();
    let mobileToken: Awaited<ReturnType<typeof issueMobileToken>> | null =
      null;
    if (client.includes("flutter") || client.includes("mobile")) {
      mobileToken = await issueMobileToken({
        userId: user.id,
        userAgent: h.get("user-agent"),
        ip:
          h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          h.get("x-real-ip") ||
          null,
      });
    }

    return applyCookies(
      privateJson({
        ok: true,
        needsPinSetup: true,
        isNew: true,
        user: {
          id: user.id,
          phone: user.phoneLocal,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        ...(mobileToken || {}),
      })
    );
  } catch (err) {
    console.error("[auth/signup/verify-email]", err);
    return privateJson(
      { error: "Could not finish signup. Try again." },
      { status: 500 }
    );
  }
}
