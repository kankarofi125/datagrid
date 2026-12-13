import { randomBytes } from "crypto";
import { headers } from "next/headers";
import { getSession, requireUser } from "@/lib/auth/session";
import {
  issueMobileToken,
  resolveBearerAuth,
  revokeMobileToken,
} from "@/lib/auth/mobile-token";
import { prisma } from "@/lib/db";
import { isValidPin, verifyPin } from "@/lib/auth/pin";
import {
  maskEmail,
  resolveUserByIdentifier,
} from "@/lib/auth/resolve-identifier";
import {
  clearPinFailures,
  getPinLockStatus,
  recordPinFailure,
} from "@/lib/auth/pin-lockout";
import { startEmail2faChallenge } from "@/lib/auth/login-2fa";
import { requestOtp, verifyOtp } from "@/lib/auth/otp";
import { getGoogleAudiences, verifyGoogleIdToken } from "@/lib/auth/google";
import { privateJson } from "@/lib/http-cache";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getRedis } from "@/lib/redis";

export const runtime = "nodejs";

type Mobile2faChallenge = {
  userId: string;
  phone: string;
  email: string;
  googleSub?: string;
  googleAvatar?: string;
  googleName?: string;
  exp: number;
};

const MOBILE_2FA_TTL_SEC = 10 * 60;
const localMobile2fa = new Map<string, Mobile2faChallenge>();

async function parkMobile2faChallenge(
  data: Omit<Mobile2faChallenge, "exp">
): Promise<string> {
  const token = `mfa_${randomBytes(24).toString("base64url")}`;
  const payload: Mobile2faChallenge = {
    ...data,
    exp: Date.now() + MOBILE_2FA_TTL_SEC * 1000,
  };
  const redis = getRedis();
  if (redis) {
    try {
      await redis.set(`mobile-2fa:${token}`, payload, { ex: MOBILE_2FA_TTL_SEC });
      return token;
    } catch {
      // fall through
    }
  }
  localMobile2fa.set(token, payload);
  return token;
}

async function readMobile2faChallenge(
  token: string
): Promise<Mobile2faChallenge | null> {
  if (!token || !token.startsWith("mfa_")) return null;
  const redis = getRedis();
  if (redis) {
    try {
      const hit = await redis.get<Mobile2faChallenge>(`mobile-2fa:${token}`);
      if (hit && hit.exp > Date.now()) return hit;
      return null;
    } catch {
      // fall through
    }
  }
  const hit = localMobile2fa.get(token);
  if (!hit || hit.exp <= Date.now()) {
    localMobile2fa.delete(token);
    return null;
  }
  return hit;
}

async function deleteMobile2faChallenge(token: string) {
  localMobile2fa.delete(token);
  const redis = getRedis();
  if (redis) {
    await redis.del(`mobile-2fa:${token}`).catch(() => {});
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`mobile-auth:${ip}`, {
      limit: 25,
      windowSec: 300,
    });
    if (!rl.allowed) {
      return privateJson(
        { error: "Too many auth requests. Try again shortly." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "pin");
    const h = await headers();
    const ua = h.get("user-agent");

    if (action === "google") {
      const idToken = String(body.idToken || "").trim();
      if (!idToken) {
        return privateJson(
          { error: "Google ID token required", code: "ID_TOKEN_REQUIRED" },
          { status: 400 }
        );
      }

      const audiences = getGoogleAudiences();
      if (audiences.length === 0) {
        return privateJson(
          {
            error: "Google Sign-In is not configured on the server.",
            code: "GOOGLE_CONFIG",
          },
          { status: 503 }
        );
      }

      let identity;
      try {
        identity = await verifyGoogleIdToken({
          idToken,
          audiences,
          requireNonce: false,
        });
      } catch (err) {
        console.warn(
          "[auth/mobile/token] google verify failed",
          err instanceof Error ? err.message : err
        );
        return privateJson(
          {
            error: "Could not verify Google account. Try again.",
            code: "GOOGLE_INVALID",
          },
          { status: 401 }
        );
      }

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

      if (!byEmail) {
        return privateJson({
          ok: true,
          needsSignup: true,
          google: {
            email: identity.email,
            name: identity.name || null,
          },
          message: "Add your Nigerian number to finish creating your account.",
        });
      }

      if (!byEmail.isActive) {
        return privateJson(
          { error: "This account is suspended.", code: "SUSPENDED" },
          { status: 403 }
        );
      }

      if (byEmail.googleSub && byEmail.googleSub !== identity.sub) {
        return privateJson(
          {
            error:
              "That email is linked to a different Google account. Sign in with phone or email.",
            code: "GOOGLE_MISMATCH",
          },
          { status: 409 }
        );
      }

      const email = (byEmail.email || identity.email).trim().toLowerCase();

      // Defer linking googleSub until 2FA completes.
      if (byEmail.totpEnabled && email) {
        const challengeToken = await parkMobile2faChallenge({
          userId: byEmail.id,
          phone: byEmail.phone,
          email,
          googleSub: identity.sub,
          googleAvatar: identity.picture,
          googleName: identity.name,
        });

        const otp = await requestOtp({
          email,
          purpose: "login_2fa",
          channels: "email",
          skipCooldown: true,
          firstName:
            byEmail.name?.split(" ")[0] ||
            identity.name?.split(" ")[0] ||
            "Customer",
        });
        return privateJson({
          ok: true,
          needs2fa: true,
          challengeToken,
          needsPinSetup: !byEmail.pinHash,
          emailHint: maskEmail(email),
          expiresInSec:
            otp.ok && "expiresInSec" in otp ? otp.expiresInSec : 120,
          emailFailed: !otp.ok,
          message: otp.ok
            ? "Enter the email code to finish signing in."
            : "Email code failed — use phone OTP instead.",
        });
      }

      await prisma.user.update({
        where: { id: byEmail.id },
        data: {
          googleSub: identity.sub,
          googleAvatar: identity.picture || byEmail.googleAvatar,
          name: byEmail.name || identity.name || null,
          email,
          lastLoginAt: new Date(),
        },
      });

      const token = await issueMobileToken({
        userId: byEmail.id,
        userAgent: ua,
        ip,
      });

      return privateJson({
        ok: true,
        needs2fa: false,
        needsPinSetup: !byEmail.pinHash,
        user: {
          id: byEmail.id,
          phone: byEmail.phoneLocal,
          name: byEmail.name || identity.name,
          email,
          role: byEmail.role,
        },
        ...token,
      });
    }

    if (action === "from_session") {
      // Enforce idle timeout, session revocation, isActive, and PIN setup.
      const session = await requireUser();
      if (!session?.userId) {
        return privateJson({ error: "Not signed in" }, { status: 401 });
      }
      const token = await issueMobileToken({
        userId: session.userId,
        userAgent: ua,
        ip,
      });
      return privateJson({ ok: true, ...token });
    }

    if (action === "refresh") {
      const current = await resolveBearerAuth({ allowWithoutPin: true });
      if (!current?.userId) {
        return privateJson({ error: "Invalid token" }, { status: 401 });
      }
      if (current.mobileToken) {
        await revokeMobileToken(current.mobileToken);
      }
      const token = await issueMobileToken({
        userId: current.userId,
        userAgent: ua,
        ip,
      });
      return privateJson({ ok: true, ...token });
    }

    if (action === "otp") {
      const phone = body.phone ? String(body.phone) : "";
      const email = body.email ? String(body.email) : "";
      const code = String(body.code || "");
      const challengeToken = String(body.challengeToken || "").trim();

      // --- 2FA completion branch (bound to verified first factor) ---
      if (challengeToken) {
        const challenge = await readMobile2faChallenge(challengeToken);
        if (!challenge) {
          return privateJson(
            { error: "2FA session expired. Sign in again.", code: "2FA_EXPIRED" },
            { status: 401 }
          );
        }

        const usePhone = body.channel === "phone" || Boolean(phone && !email);
        const result = usePhone
          ? await verifyOtp(challenge.phone, code, { purpose: "login_2fa" })
          : await verifyOtp(challenge.email, code, {
              email: challenge.email,
              purpose: "login_2fa",
            });

        if (!result.ok) {
          return privateJson({ error: result.error }, { status: 400 });
        }

        await deleteMobile2faChallenge(challengeToken);

        const user = await prisma.user.findUnique({
          where: { id: challenge.userId },
        });
        if (!user || !user.isActive) {
          return privateJson(
            { error: "This account is suspended.", code: "SUSPENDED" },
            { status: 403 }
          );
        }

        const linkGoogle =
          challenge.googleSub &&
          (!user.googleSub || user.googleSub === challenge.googleSub);

        await prisma.user.update({
          where: { id: user.id },
          data: {
            lastLoginAt: new Date(),
            ...(linkGoogle
              ? {
                  googleSub: challenge.googleSub,
                  googleAvatar: challenge.googleAvatar || user.googleAvatar,
                  name: user.name || challenge.googleName || null,
                }
              : {}),
          },
        });

        const token = await issueMobileToken({
          userId: user.id,
          userAgent: ua,
          ip,
        });
        return privateJson({
          ok: true,
          needsPinSetup: !user.pinHash,
          user: {
            id: user.id,
            phone: user.phoneLocal,
            name: user.name,
            email: user.email,
            role: user.role,
          },
          ...token,
        });
      }

      // --- Standard OTP login (blocked when 2FA is enabled) ---
      const result = await verifyOtp(phone || email, code, {
        email: email || undefined,
        purpose: "login",
      });
      if (!result.ok) {
        return privateJson({ error: result.error }, { status: 400 });
      }

      let user = result.phone
        ? await prisma.user.findUnique({ where: { phone: result.phone } })
        : null;
      if (!user && result.email) {
        user = await prisma.user.findFirst({
          where: { email: { equals: result.email, mode: "insensitive" } },
        });
      }
      if (!user || !user.isActive) {
        return privateJson(
          {
            error:
              "No account found. Create an account on the website or app signup.",
            code: "ACCOUNT_REQUIRED",
          },
          { status: 404 }
        );
      }

      if (user.totpEnabled && user.email && user.pinHash) {
        return privateJson(
          {
            error:
              "Email 2FA is enabled on this account. Sign in with PIN or Google first.",
            code: "2FA_FIRST_FACTOR_REQUIRED",
          },
          { status: 403 }
        );
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      const token = await issueMobileToken({
        userId: user.id,
        userAgent: ua,
        ip,
      });
      return privateJson({
        ok: true,
        needsPinSetup: !user.pinHash,
        user: {
          id: user.id,
          phone: user.phoneLocal,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        ...token,
      });
    }

    // Default: PIN login
    const pin = String(body.pin || "");
    if (!isValidPin(pin)) {
      return privateJson({ error: "PIN must be 4 digits" }, { status: 400 });
    }

    const resolved = await resolveUserByIdentifier({
      phone: body.phone ? String(body.phone) : undefined,
      email: body.email ? String(body.email) : undefined,
    });
    if (!resolved.ok) {
      return privateJson(
        { error: resolved.error, code: resolved.code },
        { status: resolved.code === "NOT_FOUND" ? 404 : 400 }
      );
    }

    const user = resolved.user;
    if (!user.isActive) {
      return privateJson(
        { error: "This account is suspended." },
        { status: 403 }
      );
    }
    if (!user.pinHash) {
      return privateJson(
        { error: "Set up your PIN first.", code: "PIN_REQUIRED" },
        { status: 400 }
      );
    }

    const lock = await getPinLockStatus(user.phone);
    if (lock.locked) {
      return privateJson(
        {
          error: `Too many incorrect PINs. Try again in ${lock.retryAfterSec}s.`,
          code: "PIN_LOCKED",
          retryAfterSec: lock.retryAfterSec,
        },
        { status: 429 }
      );
    }

    const ok = await verifyPin(pin, user.pinHash);
    if (!ok) {
      const fail = await recordPinFailure(user.phone);
      return privateJson(
        {
          error: "Incorrect PIN",
          attemptsLeft: fail.attemptsLeft,
          code: fail.locked ? "PIN_LOCKED" : undefined,
          retryAfterSec: fail.retryAfterSec,
        },
        { status: fail.locked ? 429 : 401 }
      );
    }
    await clearPinFailures(user.phone);

    if (user.totpEnabled && user.email) {
      const challengeToken = await parkMobile2faChallenge({
        userId: user.id,
        phone: user.phone,
        email: user.email,
      });
      const session = await getSession();
      const challenge = await startEmail2faChallenge(session, {
        id: user.id,
        phone: user.phone,
        email: user.email,
        name: user.name,
        role: user.role,
        totpEnabled: user.totpEnabled,
      });
      return privateJson({
        ok: true,
        needs2fa: true,
        challengeToken,
        emailHint: challenge.emailHint,
        expiresInSec: challenge.expiresInSec ?? 120,
        emailFailed: !challenge.ok,
        message: challenge.ok
          ? "Enter the email code"
          : "Email failed — use phone OTP",
      });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = await issueMobileToken({
      userId: user.id,
      userAgent: ua,
      ip,
    });

    return privateJson({
      ok: true,
      needs2fa: false,
      needsPinSetup: false,
      user: {
        id: user.id,
        phone: user.phoneLocal,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      ...token,
    });
  } catch (err) {
    console.error("[auth/mobile/token]", err);
    return privateJson(
      { error: "Mobile auth failed. Try again." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (m?.[1]) {
    await revokeMobileToken(m[1].trim());
  }
  return privateJson({ ok: true });
}

export async function GET() {
  const user = await resolveBearerAuth({ allowWithoutPin: true });
  if (!user) {
    return privateJson({ isLoggedIn: false });
  }
  const dbUser = await prisma.user.findUnique({
    where: { id: user.userId },
    include: { wallets: true },
  });
  if (!dbUser || !dbUser.isActive) return privateJson({ isLoggedIn: false });
  const main = dbUser.wallets.find((w) => w.kind === "MAIN");
  return privateJson({
    isLoggedIn: true,
    needsPinSetup: Boolean(user.needsPinSetup),
    user: {
      id: dbUser.id,
      phone: dbUser.phoneLocal,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role,
      referralCode: dbUser.referralCode,
      balance: Number(main?.balance ?? 0),
    },
  });
}
