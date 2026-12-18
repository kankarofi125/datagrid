import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getSettingNumber } from "@/lib/settings";
import { isReferralSignupBonusEnabled } from "@/lib/features";
import { isAgentRole } from "@/lib/commissions";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { SITE_ORIGIN } from "@/lib/site";

function maskLocalPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return "••••";
  return `${digits.slice(0, 4)}***${digits.slice(-4)}`;
}

export async function GET() {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const data = await cached(
    CacheKeys.referrals(session.userId),
    async () => {
      const user = await prisma.user.findUnique({
        where: { id: session.userId },
        include: {
          wallets: true,
          referrals: {
            select: {
              id: true,
              phoneLocal: true,
              createdAt: true,
              lifetimeVolume: true,
            },
            orderBy: { createdAt: "desc" },
            take: 50,
          },
        },
      });
      if (!user) return null;

      const [commissions, totalAgg] = await Promise.all([
        prisma.commission.findMany({
          where: { earnerId: user.id },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
        prisma.commission.aggregate({
          where: { earnerId: user.id },
          _sum: { amount: true },
        }),
      ]);

      const earned = Number(totalAgg._sum.amount ?? 0);
      const commissionWallet = user.wallets.find(
        (wallet) => wallet.kind === "COMMISSION"
      );
      const threshold = Math.max(
        1_000,
        await getSettingNumber("agent.volume_threshold_ngn")
      );
      const signupBonus = isReferralSignupBonusEnabled()
        ? await getSettingNumber("referral.signup_bonus_ngn")
        : 0;
      const purchaseBps = await getSettingNumber("referral.purchase_pct_bps");
      const windowMonths = await getSettingNumber("referral.window_months");

      return {
        referralCode: user.referralCode,
        link: `${SITE_ORIGIN}/login?ref=${user.referralCode}`,
        role: user.role,
        isAgent: isAgentRole(user.role),
        agentSince: user.agentSince,
        lifetimeVolume: Number(user.lifetimeVolume),
        agentThreshold: threshold,
        progressPct: Math.min(
          100,
          (Number(user.lifetimeVolume) / threshold) * 100
        ),
        commissionBalance: Number(commissionWallet?.balance ?? 0),
        totalEarned: earned,
        signupBonus,
        purchasePct: purchaseBps / 100,
        windowMonths,
        referrals: user.referrals.map((referral) => ({
          id: referral.id,
          phone: maskLocalPhone(referral.phoneLocal),
          joinedAt: referral.createdAt,
          volume: Number(referral.lifetimeVolume),
        })),
        commissions: commissions.map((commission) => ({
          id: commission.id,
          kind: commission.kind,
          amount: Number(commission.amount),
          rateBps: commission.rateBps,
          createdAt: commission.createdAt,
        })),
      };
    },
    {
      ttl: CacheTTL.user,
      tags: [CacheTags.wallet(session.userId), CacheTags.settings],
    }
  );

  if (!data) return privateJson({ error: "Not found" }, { status: 404 });
  const signupBonusEnabled = isReferralSignupBonusEnabled();
  return privateJson({
    ...data,
    signupBonus: signupBonusEnabled ? data.signupBonus : 0,
  });
}
