import { startEmail2faChallenge } from "@/lib/auth/login-2fa";
import { verifyOtp } from "@/lib/auth/otp";
import { clearPinLocks } from "@/lib/auth/pin-lockout";
import { findResetUser } from "@/lib/auth/pin-reset";
import { allowNewPin } from "@/lib/auth/security-action";
import { markSessionLogin, openRouteSession } from "@/lib/auth/session";
import { CacheKeys, invalidate } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * The code from the phone: signs in, with ten minutes to choose a new PIN (POST /api/auth/pin).
 * An account with email two-factor needs its email code as well before that.
 */
export async function POST(req: Request) {
  try {
    const limit = await checkRateLimit(`otp-verify:${getClientIp(req)}`, { limit: 20, windowSec: 300 });
    if (!limit.allowed) {
      return privateJson({ error: "Too many attempts. Wait a moment and try again." }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    const found = await findResetUser(body);
    if ("refusal" in found) return found.refusal;
    const { user } = found;

    const result = await verifyOtp(user.phone, String(body.code || ""), { purpose: "pin_reset" });
    if (!result.ok) return privateJson({ error: result.error }, { status: 400 });

    const { session, applyCookies } = await openRouteSession(req);

    if (user.totpEnabled && user.email) {
      const challenge = await startEmail2faChallenge(session, user, { resetPin: true });
      return applyCookies(
        privateJson({
          ok: true,
          needs2fa: true,
          emailHint: challenge.emailHint,
          expiresInSec: challenge.expiresInSec,
          emailFailed: !challenge.ok,
        })
      );
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await invalidate(CacheKeys.appShell(user.id));
    await clearPinLocks(user.id, ["login"]);

    markSessionLogin(session, {
      userId: user.id,
      phone: user.phone,
      role: user.role,
      needsPinSetup: !user.pinHash,
    });
    allowNewPin(session, user.id);
    await session.save();

    return applyCookies(privateJson({ ok: true, needs2fa: false }));
  } catch (err) {
    console.error("[auth/pin/reset/verify]", err);
    return privateJson({ error: "Could not check the code. Try again." }, { status: 500 });
  }
}
