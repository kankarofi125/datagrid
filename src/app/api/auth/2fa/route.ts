import { requireUser } from "@/lib/auth/session";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { prisma } from "@/lib/db";
import { CacheKeys, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";

/**
 * Toggle email login 2FA (User.totpEnabled).
 * Enabling requires a verified email.
 * Disabling requires transaction PIN step-up with atomic brute-force lockout.
 */
export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const enabled = Boolean(body.enabled);

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      totpEnabled: true,
      pinHash: true,
    },
  });
  if (!user) {
    return privateJson({ error: "User not found" }, { status: 404 });
  }

  if (enabled && (!user.email || !user.email.includes("@"))) {
    return privateJson(
      {
        error:
          "Add an email address to your profile before enabling email 2FA.",
        code: "EMAIL_REQUIRED",
      },
      { status: 400 }
    );
  }

  if (!enabled && user.totpEnabled) {
    const pin = String(body.pin || "");
    const pinCheck = await verifyTransactionPinWithLockout(
      user.id,
      pin,
      user.pinHash
    );
    if (!pinCheck.ok) {
      return privateJson(
        {
          error:
            pinCheck.code === "PIN_INVALID"
              ? pinCheck.error
              : pinCheck.code === "PIN_LOCKED"
                ? pinCheck.error
                : "Enter your transaction PIN to turn off email 2FA.",
          code: pinCheck.code,
          attemptsLeft: pinCheck.attemptsLeft,
          retryAfterSec: pinCheck.retryAfterSec,
        },
        { status: pinCheck.status }
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { totpEnabled: enabled },
    select: { totpEnabled: true, email: true },
  });

  await invalidate([
    CacheKeys.userProfile(session.userId),
    CacheKeys.dashboard(session.userId),
  ]);

  return privateJson({
    ok: true,
    enabled: updated.totpEnabled,
    email: updated.email,
  });
}

export async function GET() {
  const session = await requireUser({ allowWithoutPin: true });
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { totpEnabled: true, email: true },
  });
  return privateJson({
    ok: true,
    enabled: Boolean(user?.totpEnabled),
    email: user?.email || null,
  });
}
