import { UserRole } from "@prisma/client";
import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { privateJson } from "@/lib/http-cache";

/**
 * If the database has zero active SUPER_ADMIN accounts (e.g. seeded before
 * SUPER_ADMIN was set on the primary admin account), promote the first active
 * authenticated ADMIN so the platform owner is never permanently locked out of
 * gateways, financial settings, or staff management. Once any SUPER_ADMIN
 * exists, ordinary ADMIN accounts remain restricted.
 */
export async function ensureSuperAdminBootstrap(
  userId: string,
  currentRole: UserRole
): Promise<UserRole> {
  if (currentRole !== UserRole.ADMIN) return currentRole;
  const activeSuperCount = await prisma.user.count({
    where: { role: UserRole.SUPER_ADMIN, isActive: true },
  });
  if (activeSuperCount > 0) return currentRole;

  await prisma.user.update({
    where: { id: userId },
    data: { role: UserRole.SUPER_ADMIN },
  });
  await writeAudit({
    actorId: userId,
    action: "BOOTSTRAP_SUPER_ADMIN",
    entityType: "User",
    entityId: userId,
    before: { role: UserRole.ADMIN },
    after: { role: UserRole.SUPER_ADMIN },
  }).catch(() => {});

  return UserRole.SUPER_ADMIN;
}

export async function adminGate() {
  const session = await requireAdmin();
  if (!session) {
    return {
      session: null as null,
      error: privateJson({ error: "Not found" }, { status: 404 }),
    };
  }
  // Refresh role & active status from DB in case session is stale
  const user = await prisma.user.findUnique({
    where: { id: session.userId! },
    select: { role: true, id: true, isActive: true },
  });
  if (
    !user ||
    !user.isActive ||
    (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN")
  ) {
    return {
      session: null as null,
      error: privateJson({ error: "Not found" }, { status: 404 }),
    };
  }
  const effectiveRole = await ensureSuperAdminBootstrap(user.id, user.role);
  return {
    session: { ...session, userId: user.id, role: effectiveRole },
    error: null,
  };
}
