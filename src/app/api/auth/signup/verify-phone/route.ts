import { requestOtp, verifyOtp } from "@/lib/auth/otp";
import { getLivePendingSignup, openRouteSession } from "@/lib/auth/session";
import { maskEmail } from "@/lib/auth/resolve-identifier";
import { privateJson } from "@/lib/http-cache";

export const runtime = "nodejs";

/**
 * Confirm phone OTP for pending signup, then send email OTP (unless Google already verified email).
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const code = String(body.code || "");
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

    const result = await verifyOtp(pending.phone, code, {
      purpose: "signup_phone",
    });
    if (!result.ok) {
      return privateJson({ error: result.error }, { status: 400 });
    }

    session.pendingSignup = {
      ...pending,
      phoneVerified: true,
      expiresAt: Math.max(pending.expiresAt, Date.now() + 15 * 60 * 1000),
    };
    await session.save();

    // Google already proved this email — finish after phone only.
    if (session.pendingSignup.emailVerified) {
      return applyCookies(
        privateJson({
          ok: true,
          step: "create",
          emailSkipped: true,
          emailHint: maskEmail(pending.email),
        })
      );
    }

    const emailOtp = await requestOtp({
      email: pending.email,
      purpose: "signup_email",
      channels: "email",
      firstName: pending.name.split(" ")[0],
      skipCooldown: true,
    });

    if (!emailOtp.ok) {
      session.pendingSignup.emailUnsent = true;
      await session.save();
      return applyCookies(
        privateJson(
          {
            error:
              emailOtp.error ||
              "Phone verified, but we could not email a code.",
            code: "EMAIL_OTP_FAILED",
            phoneVerified: true,
          },
          { status: 502 }
        )
      );
    }

    return applyCookies(
      privateJson({
        ok: true,
        step: "email-otp",
        emailHint: maskEmail(pending.email),
        expiresInSec:
          "expiresInSec" in emailOtp ? emailOtp.expiresInSec : 120,
      })
    );
  } catch (err) {
    console.error("[auth/signup/verify-phone]", err);
    return privateJson(
      { error: "Could not verify phone. Try again." },
      { status: 500 }
    );
  }
}
