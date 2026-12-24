import { adminGate } from "@/lib/admin";
import { writeAudit } from "@/lib/audit";
import { hashPassword, refuseWrongPassword } from "@/lib/auth/admin-password";
import { passwordProblem } from "@/lib/auth/password-policy";
import {
  getAdminSession,
  isSameOriginRequest,
  markSessionLogin,
  revokeAllUserSessions,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Change your own admin password. Every other device is signed out. */
export async function POST(req: Request) {
  if (!isSameOriginRequest(req, { allowTrustedCustomerSubdomains: false })) {
    return privateJson({ error: "Forbidden" }, { status: 403 });
  }
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const currentPassword = String(body.currentPassword || "");
  const newPassword = String(body.newPassword || "");

  const refusal = await refuseWrongPassword(session!.userId, currentPassword);
  if (refusal) return refusal;

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session!.userId },
    select: { id: true, username: true, name: true, phone: true, role: true },
  });
  const problem =
    newPassword === currentPassword
      ? "Choose a password you are not using now."
      : passwordProblem(newPassword, user);
  if (problem) {
    return privateJson({ error: problem, field: "newPassword" }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword) },
  });
  await revokeAllUserSessions(user.id);

  // This device stays signed in, with a session newer than the cut-off above.
  const current = await getAdminSession();
  markSessionLogin(current, {
    userId: user.id,
    phone: user.phone,
    role: user.role,
    adminUsername: user.username || session!.adminUsername,
  });
  await current.save();

  await writeAudit({
    actorId: user.id,
    action: "ADMIN_PASSWORD_CHANGE",
    entityType: "User",
    entityId: user.id,
    ip: getClientIp(req),
  });
  return privateJson({ ok: true });
}
