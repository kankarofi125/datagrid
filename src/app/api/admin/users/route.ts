import type { KycStatus, KycTier } from "@prisma/client";
import { adminGate } from "@/lib/admin";
import { revokeAllUserSessions } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { cached, CacheKeys, CacheTags, CacheTTL, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { getClientIp } from "@/lib/rate-limit";

const VALID_ROLES = new Set(["USER", "AGENT", "ADMIN"]);
const VALID_KYC_STATUS = new Set<KycStatus>([
  "NONE",
  "PENDING",
  "APPROVED",
  "REJECTED",
]);
const VALID_KYC_TIER = new Set<KycTier>(["T0", "T1", "T2", "T3"]);

export async function GET(req: Request) {
  const { error } = await adminGate();
  if (error) return error;

  const q = new URL(req.url).searchParams.get("q")?.trim();
  const data = await cached(
    CacheKeys.adminUsers(q),
    async () => {
      const users = await prisma.user.findMany({
        // Staff are managed on /admin/team.
        where: {
          role: { in: ["USER", "AGENT"] },
          ...(q && {
            OR: [
              { phoneLocal: { contains: q } },
              { phone: { contains: q } },
              { name: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { referralCode: { contains: q.toUpperCase() } },
            ],
          }),
        },
        include: {
          wallets: true,
          virtualAccounts: {
            where: { provider: "PAYRANT", isActive: true },
            take: 1,
            select: { accountNumber: true, bankName: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      });

      return {
        users: users.map((user) => ({
          id: user.id,
          phone: user.phoneLocal,
          name: user.name,
          email: user.email,
          role: user.role,
          kycTier: user.kycTier,
          kycStatus: user.kycStatus,
          isActive: user.isActive,
          lifetimeVolume: Number(user.lifetimeVolume),
          referralCode: user.referralCode,
          payrantAccount: user.virtualAccounts[0]?.accountNumber ?? null,
          balance: Number(
            user.wallets.find((wallet) => wallet.kind === "MAIN")?.balance ?? 0
          ),
          commissionBalance: Number(
            user.wallets.find((wallet) => wallet.kind === "COMMISSION")?.balance ?? 0
          ),
          createdAt: user.createdAt,
        })),
      };
    },
    { ttl: CacheTTL.operational, tags: [CacheTags.admin] }
  );

  return privateJson(data);
}

export async function PATCH(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "").trim();
  if (!id) return privateJson({ error: "id required" }, { status: 400 });

  const before = await prisma.user.findUnique({ where: { id } });
  if (!before) return privateJson({ error: "Not found" }, { status: 404 });

  // Prevent ordinary ADMINs from modifying ANY field on ADMIN/SUPER_ADMIN targets.
  const targetIsStaff =
    before.role === "ADMIN" || before.role === "SUPER_ADMIN";
  if (targetIsStaff && session!.role !== "SUPER_ADMIN") {
    return privateJson(
      { error: "Only SUPER_ADMIN can modify admin accounts" },
      { status: 403 }
    );
  }

  // Prevent self-suspension or self-demotion.
  if (id === session!.userId) {
    if (body.isActive === false || (body.role && body.role !== before.role)) {
      return privateJson(
        { error: "Cannot suspend or demote your own account" },
        { status: 400 }
      );
    }
  }

  const data: {
    role?: "USER" | "AGENT" | "ADMIN";
    isActive?: boolean;
    kycStatus?: KycStatus;
    kycTier?: KycTier;
  } = {};

  if (body.role !== undefined) {
    const nextRole = String(body.role);
    if (!VALID_ROLES.has(nextRole)) {
      return privateJson({ error: "Invalid role" }, { status: 400 });
    }
    if (nextRole === "ADMIN" && session!.role !== "SUPER_ADMIN") {
      return privateJson(
        { error: "Only SUPER_ADMIN can grant ADMIN role" },
        { status: 403 }
      );
    }
    data.role = nextRole as "USER" | "AGENT" | "ADMIN";
  }

  if (body.isActive != null) {
    data.isActive = Boolean(body.isActive);
  }

  if (body.kycStatus !== undefined) {
    const kycStatus = String(body.kycStatus) as KycStatus;
    if (!VALID_KYC_STATUS.has(kycStatus)) {
      return privateJson({ error: "Invalid kycStatus" }, { status: 400 });
    }
    data.kycStatus = kycStatus;
  }

  if (body.kycTier !== undefined) {
    const kycTier = String(body.kycTier) as KycTier;
    if (!VALID_KYC_TIER.has(kycTier)) {
      return privateJson({ error: "Invalid kycTier" }, { status: 400 });
    }
    data.kycTier = kycTier;
  }

  const after = await prisma.user.update({
    where: { id },
    data: {
      ...data,
      agentSince:
        data.role === "AGENT" && !before.agentSince
          ? new Date()
          : before.agentSince,
    },
  });

  // Immediately revoke all web + mobile sessions if user was suspended or changed role.
  if (
    (before.isActive && after.isActive === false) ||
    before.role !== after.role
  ) {
    await revokeAllUserSessions(id);
  }

  await writeAudit({
    actorId: session!.userId,
    action: "USER_UPDATE",
    entityType: "User",
    entityId: id,
    ip: getClientIp(req),
    before: {
      role: before.role,
      isActive: before.isActive,
      kycStatus: before.kycStatus,
      kycTier: before.kycTier,
    },
    after: {
      role: after.role,
      isActive: after.isActive,
      kycStatus: after.kycStatus,
      kycTier: after.kycTier,
    },
  });
  await invalidate([
    CacheKeys.userProfile(id),
    CacheKeys.appShell(id),
    CacheKeys.dashboard(id),
  ]);
  await invalidate(CacheTags.admin, true).catch(() => {});

  return privateJson({ ok: true });
}
