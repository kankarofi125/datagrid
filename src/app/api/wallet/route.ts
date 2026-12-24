import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getMainWallet } from "@/lib/wallet/service";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { keepOrdersMoving } from "@/lib/orders/watch";

export async function GET() {
  const session = await requireUser();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  keepOrdersMoving();
  const userId = session.userId;
  const data = await cached(
    CacheKeys.wallet(userId),
    async () => {
      const [wallet, commission, userMeta] = await Promise.all([
        getMainWallet(userId),
        prisma.wallet.findUnique({
          where: { userId_kind: { userId, kind: "COMMISSION" } },
        }),
        prisma.user.findUnique({
          where: { id: userId },
          select: {
            name: true,
            email: true,
            phoneLocal: true,
            kycTier: true,
            kycStatus: true,
            virtualAccounts: {
              where: { provider: "PAYRANT", isActive: true },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        }),
      ]);
      const ledger = await prisma.walletLedger.findMany({
        where: { walletId: wallet.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      });
      const va = userMeta?.virtualAccounts[0] ?? null;

      return {
        balance: Number(wallet.balance),
        commissionBalance: Number(commission?.balance ?? 0),
        currency: "NGN",
        profile: {
          name: userMeta?.name || "",
          email: userMeta?.email || "",
          phone: userMeta?.phoneLocal || "",
          kycTier: userMeta?.kycTier || "T0",
          kycStatus: userMeta?.kycStatus || "NONE",
        },
        virtualAccount: va
          ? {
              accountNumber: va.accountNumber,
              bankName: va.bankName,
              accountName: va.accountName,
              provider: va.provider,
            }
          : null,
        ledger: ledger.map((l) => ({
          id: l.id,
          direction: l.direction,
          amount: Number(l.amount),
          balanceAfter: Number(l.balanceAfter),
          memo: l.memo,
          createdAt: l.createdAt,
        })),
        cachedAt: new Date().toISOString(),
      };
    },
    { ttl: CacheTTL.realtime, staleTtl: 300, tags: [CacheTags.wallet(userId)] }
  );

  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "private, no-store",
      "X-Cache-Layer": "hybrid",
    },
  });
}
