import "server-only";

import { prisma } from "@/lib/db";
import { RESET_CODES_PER_DAY, resetCodeWait } from "@/lib/auth/pin-reset-limit";
import { resolveUserByIdentifier, type ResolvedUser } from "@/lib/auth/resolve-identifier";
import { isStaffRole } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

/** The customer who asks for a new PIN at sign-in, or the reply that says why not. */
export async function findResetUser(
  body: { phone?: unknown; email?: unknown }
): Promise<{ user: ResolvedUser } | { refusal: Response }> {
  const refuse = (error: string, code: string | undefined, status: number) => ({
    refusal: privateJson({ error, code }, { status }),
  });
  const found = await resolveUserByIdentifier({
    phone: body.phone ? String(body.phone) : undefined,
    email: body.email ? String(body.email) : undefined,
  });
  if (!found.ok) return refuse(found.error, found.code, found.code === "NOT_FOUND" ? 404 : 400);
  if (isStaffRole(found.user.role)) {
    return refuse(
      "Administrator accounts cannot sign in here. Use the Admin portal.",
      "ADMIN_ACCOUNT_ISOLATED",
      403
    );
  }
  if (!found.user.isActive) {
    return refuse("This account is suspended. Contact support.", "ACCOUNT_SUSPENDED", 403);
  }
  return { user: found.user };
}

/** Seconds until another reset code may be sent to this phone. */
export async function waitForResetCode(phone: string): Promise<number> {
  const sent = await prisma.otpChallenge.findMany({
    where: { phone, purpose: "pin_reset" },
    orderBy: { createdAt: "desc" },
    take: RESET_CODES_PER_DAY,
    select: { createdAt: true },
  });
  return resetCodeWait(sent.map(({ createdAt }) => createdAt.getTime()));
}
