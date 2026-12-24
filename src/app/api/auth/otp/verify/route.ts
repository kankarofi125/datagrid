import { customAlphabet } from "nanoid";
import { verifyOtp } from "@/lib/auth/otp";
import { clearPinLocks } from "@/lib/auth/pin-lockout";
import { allowNewPin } from "@/lib/auth/security-action";
import {
  isStaffRole,
  markSessionLogin,
  openRouteSession,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { CacheKeys, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

const refCode = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 8);

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`otp-verify:${ip}`, {
      limit: 20,
      windowSec: 300,
    });
    if (!rl.allowed) {
      return privateJson(
        { error: "Too many attempts. Wait a moment and try again." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const phone = String(body.phone || "");
    const code = String(body.code || "");
    const { session, applyCookies } = await openRouteSession(req);
    const pendingGoogle =
      session.pendingGoogle && session.pendingGoogle.expiresAt > Date.now()
        ? session.pendingGoogle
        : undefined;
    const pending2fa =
      session.pendingLogin2fa && session.pendingLogin2fa.expiresAt > Date.now()
        ? session.pendingLogin2fa
        : undefined;

    // --- Login email 2FA (after PIN or Google) ---
    if (body.login2fa === true || (pending2fa && body.purpose === "login2fa")) {
      if (!pending2fa) {
        delete session.pendingLogin2fa;
        await session.save();
        return applyCookies(
          privateJson(
            {
              error: "Your 2FA step expired. Sign in again.",
              code: "2FA_EXPIRED",
              recovery: "start",
            },
            { status: 401 }
          )
        );
      }

      const result = await verifyOtp(pending2fa.email, code, {
        email: pending2fa.email,
        purpose: "login_2fa",
      });
      if (!result.ok) {
        return privateJson({ error: result.error }, { status: 400 });
      }

      const user = await prisma.user.findUnique({
        where: { id: pending2fa.userId },
        select: {
          id: true,
          phone: true,
          phoneLocal: true,
          name: true,
          role: true,
          isActive: true,
          pinHash: true,
          googleSub: true,
          googleAvatar: true,
          email: true,
        },
      });
      if (!user || !user.isActive || isStaffRole(user.role)) {
        delete session.pendingLogin2fa;
        await session.save();
        return applyCookies(
          privateJson(
            {
              error: user && isStaffRole(user.role)
                ? "Administrator accounts must sign in on the Admin portal."
                : "This account is suspended. Contact support.",
              code:
                user && isStaffRole(user.role)
                  ? "ADMIN_ACCOUNT_ISOLATED"
                  : "ACCOUNT_SUSPENDED",
            },
            { status: 403 }
          )
        );
      }

      // Apply deferred Google profile binding only after 2FA passes (never overwrite existing sub).
      const linkGoogle =
        pending2fa.googleSub && (!user.googleSub || user.googleSub === pending2fa.googleSub);

      await prisma.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          ...(linkGoogle
            ? {
                googleSub: pending2fa.googleSub,
                googleAvatar: pending2fa.googleAvatar || user.googleAvatar,
                name: user.name || pending2fa.googleName || null,
              }
            : {}),
        },
      });

      await invalidate(CacheKeys.appShell(user.id));

      const needsPinSetup = !user.pinHash;
      markSessionLogin(session, {
        userId: user.id,
        phone: user.phone,
        role: user.role,
        needsPinSetup,
      });
      if (pending2fa.resetPin) {
        allowNewPin(session, user.id);
        await clearPinLocks(user.id, ["login"]);
      }
      await session.save();

      return applyCookies(
        privateJson({
          ok: true,
          needsPinSetup,
          resetPin: Boolean(pending2fa.resetPin),
          login2fa: true,
          user: {
            id: user.id,
            phone: user.phoneLocal,
            name: user.name,
            role: user.role,
          },
        })
      );
    }

    if (body.googleLink === true && !pendingGoogle) {
      delete session.pendingGoogle;
      await session.save();
      return applyCookies(
        privateJson(
          {
            error:
              "Your Google sign-in expired. Please continue with Google again.",
            code: "GOOGLE_LINK_EXPIRED",
          },
          { status: 401 }
        )
      );
    }

    // --- Phone OTP fallback for an active 2FA session ---
    // Always verify strictly against the parked user's own phone (never trust client phone/email).
    // A PIN reset has used the phone already: only its email code finishes it.
    if (pending2fa && !pendingGoogle && !pending2fa.resetPin) {
      const parkedUser = await prisma.user.findUnique({
        where: { id: pending2fa.userId },
      });
      if (!parkedUser || !parkedUser.isActive || isStaffRole(parkedUser.role)) {
        delete session.pendingLogin2fa;
        await session.save();
        return applyCookies(
          privateJson(
            {
              error: parkedUser && isStaffRole(parkedUser.role)
                ? "Administrator accounts must sign in on the Admin portal."
                : "This account is suspended. Contact support.",
              code:
                parkedUser && isStaffRole(parkedUser.role)
                  ? "ADMIN_ACCOUNT_ISOLATED"
                  : "ACCOUNT_SUSPENDED",
            },
            { status: 403 }
          )
        );
      }

      const result = await verifyOtp(parkedUser.phone, code, {
        purpose: "login_2fa",
      });
      if (!result.ok || result.phone !== parkedUser.phone) {
        return privateJson(
          { error: result.ok ? "Code does not match account." : result.error },
          { status: 400 }
        );
      }

      const linkGoogle =
        pending2fa.googleSub &&
        (!parkedUser.googleSub || parkedUser.googleSub === pending2fa.googleSub);

      await prisma.user.update({
        where: { id: parkedUser.id },
        data: {
          lastLoginAt: new Date(),
          ...(linkGoogle
            ? {
                googleSub: pending2fa.googleSub,
                googleAvatar: pending2fa.googleAvatar || parkedUser.googleAvatar,
                name: parkedUser.name || pending2fa.googleName || null,
              }
            : {}),
        },
      });

      await invalidate(CacheKeys.appShell(parkedUser.id));

      const needsPinSetup = !parkedUser.pinHash;
      markSessionLogin(session, {
        userId: parkedUser.id,
        phone: parkedUser.phone,
        role: parkedUser.role,
        needsPinSetup,
      });
      await session.save();

      return applyCookies(
        privateJson({
          ok: true,
          needsPinSetup,
          isNew: needsPinSetup,
          user: {
            id: parkedUser.id,
            phone: parkedUser.phoneLocal,
            name: parkedUser.name,
            role: parkedUser.role,
            hasPin: Boolean(parkedUser.pinHash),
          },
        })
      );
    }

    // --- Standard login OTP or new Google phone-link ---
    const referral = body.referral
      ? String(body.referral)
      : pendingGoogle?.referral;

    const emailBody = body.email ? String(body.email) : undefined;
    const result = await verifyOtp(phone || emailBody || "", code, {
      email: emailBody,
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

    if (user && isStaffRole(user.role)) {
      return privateJson(
        {
          error:
            "Administrator accounts cannot sign in to the customer app. Use the Admin portal.",
          code: "ADMIN_ACCOUNT_ISOLATED",
        },
        { status: 403 }
      );
    }

    if (user && !user.isActive) {
      return privateJson(
        {
          error: "This account is suspended. Contact support.",
          code: "ACCOUNT_SUSPENDED",
        },
        { status: 403 }
      );
    }

    // Strictly enforce 2FA for existing accounts — never bypassed by pendingGoogle.
    if (user && user.totpEnabled && user.email && user.pinHash) {
      return privateJson(
        {
          error:
            "Email 2FA is on for this account. Enter your PIN first, then complete verification.",
          code: "2FA_FIRST_FACTOR_REQUIRED",
        },
        { status: 403 }
      );
    }

    if (pendingGoogle) {
      const [googleOwner, emailOwner] = await Promise.all([
        prisma.user.findUnique({
          where: { googleSub: pendingGoogle.sub },
          select: { id: true },
        }),
        prisma.user.findFirst({
          where: {
            email: { equals: pendingGoogle.email, mode: "insensitive" },
          },
          select: { id: true },
        }),
      ]);

      if (googleOwner && googleOwner.id !== user?.id) {
        return privateJson(
          {
            error:
              "This Google account is already linked to another DataGrid account. Use Continue with Google to sign in.",
            code: "GOOGLE_ALREADY_LINKED",
          },
          { status: 409 }
        );
      }
      if (emailOwner && emailOwner.id !== user?.id) {
        return privateJson(
          {
            error:
              "This Google email is already on another DataGrid account. Use Continue with Google to sign in to that account.",
            code: "GOOGLE_EMAIL_IN_USE",
          },
          { status: 409 }
        );
      }
      if (user?.googleSub && user.googleSub !== pendingGoogle.sub) {
        return privateJson(
          {
            error:
              "This account is already linked to a different Google account.",
            code: "GOOGLE_MISMATCH",
          },
          { status: 409 }
        );
      }
    }

    let createdNew = false;
    if (!user) {
      if (!pendingGoogle || !result.phone) {
        return privateJson(
          {
            error:
              "No account for this number. Create an account with your name, email, and phone.",
            code: "ACCOUNT_REQUIRED",
            signup: true,
          },
          { status: 404 }
        );
      }

      let referredById: string | undefined;
      if (referral) {
        const ref = await prisma.user.findUnique({
          where: { referralCode: referral.toUpperCase() },
        });
        if (ref?.isActive) referredById = ref.id;
      }
      user = await prisma.user.create({
        data: {
          phone: result.phone,
          phoneLocal: result.phoneLocal,
          email: pendingGoogle.email,
          name: pendingGoogle.name || null,
          googleSub: pendingGoogle.sub,
          googleAvatar: pendingGoogle.picture,
          referralCode: refCode(),
          referredById,
          lastLoginAt: new Date(),
          wallets: {
            create: [
              { kind: "MAIN", balance: 0 },
              { kind: "COMMISSION", balance: 0 },
            ],
          },
        },
      });
      createdNew = true;
      if (referredById) {
        await invalidate(CacheKeys.referrals(referredById));
      }
    } else if (pendingGoogle) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleSub: pendingGoogle.sub,
          googleAvatar: pendingGoogle.picture || user.googleAvatar,
          name: user.name || pendingGoogle.name || null,
          email: user.email || pendingGoogle.email,
          lastLoginAt: new Date(),
        },
      });
    } else {
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
    }

    await invalidate(CacheKeys.appShell(user.id));

    const needsPinSetup = !user.pinHash;
    markSessionLogin(session, {
      userId: user.id,
      phone: user.phone,
      role: user.role,
      needsPinSetup,
    });
    await session.save();

    return applyCookies(
      privateJson({
        ok: true,
        needsPinSetup,
        isNew: createdNew || needsPinSetup,
        user: {
          id: user.id,
          phone: user.phoneLocal,
          name: user.name,
          role: user.role,
          hasPin: Boolean(user.pinHash),
        },
      })
    );
  } catch (err) {
    console.error("[otp/verify]", err);
    return privateJson(
      {
        error: "Login service temporarily unavailable. Try again.",
        code: "OTP_FAILED",
      },
      { status: 500 }
    );
  }
}
