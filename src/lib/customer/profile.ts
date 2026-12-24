import "server-only";

import { cached, CacheKeys } from "@/lib/cache";
import { prisma } from "@/lib/db";

async function readProfile(userId: string) {
  const [user, activeApiKeys] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        phoneLocal: true,
        referralCode: true,
        kycTier: true,
        kycStatus: true,
        role: true,
        lifetimeVolume: true,
        pinHash: true,
        totpEnabled: true,
        isActive: true,
        googleSub: true,
        lastLoginAt: true,
        createdAt: true,
        virtualAccounts: {
          where: { provider: "PAYRANT", isActive: true },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            accountNumber: true,
            bankName: true,
            accountName: true,
            provider: true,
          },
        },
        _count: {
          select: {
            transactions: true,
            beneficiaries: true,
            schedules: true,
            referrals: true,
            tickets: true,
          },
        },
      },
    }),
    prisma.apiKey.count({ where: { userId, revokedAt: null } }),
  ]);

  if (!user) return null;
  const va = user.virtualAccounts[0] ?? null;
  // The Google subject id stays on the server; the page only needs a yes/no.
  const { googleSub, ...rest } = user;
  return {
    ...rest,
    googleLinked: Boolean(googleSub),
    virtualAccount: va,
    lifetimeVolume: Number(user.lifetimeVolume),
    pinHash: Boolean(user.pinHash),
    lastLoginAt: user.lastLoginAt?.toISOString() || null,
    createdAt: user.createdAt.toISOString(),
    activeApiKeys,
  };
}

/** The customer's profile, for the website and for the phone app. */
export function loadProfile(userId: string) {
  return cached(CacheKeys.userProfile(userId), () => readProfile(userId), {
    ttl: 15,
    staleTtl: 30,
  });
}
