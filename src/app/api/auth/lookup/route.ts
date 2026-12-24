import { prisma } from "@/lib/db";
import { isStaffRole } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { toE164, toLocalPhone } from "@/lib/phone";
import {
  maskEmail,
  normalizeEmail,
} from "@/lib/auth/resolve-identifier";
import { pinLockedFor } from "@/lib/auth/pin-lockout";
import { maskDestination } from "@/lib/auth/security-action";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

/**
 * Check whether a phone or email is registered (login entry).
 * Rate-limited and never exposes unmasked phone numbers on email lookup.
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`auth-lookup:${ip}`, {
      limit: 20,
      windowSec: 300,
    });
    if (!rl.allowed) {
      return privateJson(
        { error: "Too many lookup requests. Try again shortly." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawPhone = String(body.phone || "").trim();
    const email = normalizeEmail(String(body.email || ""));

    if (email && !rawPhone) {
      const user = await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: {
          id: true,
          role: true,
          pinHash: true,
          isActive: true,
          email: true,
          phoneLocal: true,
          totpEnabled: true,
        },
      });

      if (user && isStaffRole(user.role)) {
        return privateJson(
          {
            error:
              "Administrator accounts cannot sign in here. Use the Admin portal.",
            code: "ADMIN_ACCOUNT_ISOLATED",
          },
          { status: 403 }
        );
      }

      if (user && !user.isActive) {
        return privateJson(
          { error: "This account is suspended. Contact support." },
          { status: 403 }
        );
      }

      return privateJson({
        ok: true,
        identifierType: "email" as const,
        emailHint: user?.email ? maskEmail(user.email) : maskEmail(email),
        phoneHint: user?.phoneLocal
          ? maskDestination(user.phoneLocal, "phone")
          : null,
        exists: Boolean(user),
        hasPin: Boolean(user?.pinHash),
        email2fa: Boolean(user?.totpEnabled && user?.email),
        pinLockedSec: user?.pinHash ? await pinLockedFor("login", user.id) : 0,
        isNew: !user,
      });
    }

    const e164 = toE164(rawPhone);
    const local = toLocalPhone(rawPhone);
    if (!e164 || !local) {
      return privateJson(
        { error: "Enter a valid Nigerian phone number" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { phone: e164 },
      select: {
        id: true,
        role: true,
        pinHash: true,
        isActive: true,
        email: true,
        totpEnabled: true,
      },
    });

    if (user && isStaffRole(user.role)) {
      return privateJson(
        {
          error:
            "Administrator accounts cannot sign in here. Use the Admin portal.",
          code: "ADMIN_ACCOUNT_ISOLATED",
        },
        { status: 403 }
      );
    }

    if (user && !user.isActive) {
      return privateJson(
        { error: "This account is suspended. Contact support." },
        { status: 403 }
      );
    }

    return privateJson({
      ok: true,
      identifierType: "phone" as const,
      phone: e164,
      phoneLocal: local,
      emailHint: user?.email ? maskEmail(user.email) : null,
      exists: Boolean(user),
      hasPin: Boolean(user?.pinHash),
      email2fa: Boolean(user?.totpEnabled && user?.email),
      pinLockedSec: user?.pinHash ? await pinLockedFor("login", user.id) : 0,
      isNew: !user,
    });
  } catch (err) {
    console.error("[auth/lookup]", err);
    return privateJson(
      { error: "Could not check account. Try again." },
      { status: 500 }
    );
  }
}
