import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  creditWalletInTx,
  debitWalletInTx,
  runWalletTransaction,
  type TxClient,
} from "@/lib/wallet/service";
import { getSettingNumber } from "@/lib/settings";
import { CacheTags, invalidate } from "@/lib/cache";

const MIN_SIGNUP_BONUS_SPEND_NGN = 500;

function isUniqueConstraintError(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

/**
 * Award one-time referral signup bonus to referrer once the referred user has
 * completed qualifying delivered VTU spend (>= ₦500), preventing zero-spend
 * deposit-and-transfer bonus farming.
 */
export async function maybeSignupBonus(opts: {
  userId: string;
  transactionId?: string;
}) {
  const user = await prisma.user.findUnique({
    where: { id: opts.userId },
    select: {
      id: true,
      referredById: true,
      lifetimeVolume: true,
      isActive: true,
    },
  });
  if (!user?.isActive || !user.referredById || user.referredById === user.id) {
    return null;
  }
  if (Number(user.lifetimeVolume) < MIN_SIGNUP_BONUS_SPEND_NGN) {
    return null;
  }

  const referrer = await prisma.user.findUnique({
    where: { id: user.referredById },
    select: { id: true, isActive: true },
  });
  if (!referrer?.isActive) return null;

  const bonus = await getSettingNumber("referral.signup_bonus_ngn");
  if (!Number.isFinite(bonus) || bonus <= 0) return null;

  const earnerId = referrer.id;

  try {
    const commission = await runWalletTransaction(
      async (tx) => {
        const existing = await tx.commission.findFirst({
          where: {
            sourceUserId: user.id,
            kind: "SIGNUP_BONUS",
          },
        });
        if (existing) return null;

        const created = await tx.commission.create({
          data: {
            earnerId,
            sourceUserId: user.id,
            transactionId: opts.transactionId,
            kind: "SIGNUP_BONUS",
            amount: bonus,
          },
        });

        await creditWalletInTx(tx, {
          userId: earnerId,
          amount: bonus,
          kind: "COMMISSION",
          transactionId: opts.transactionId,
          memo: "Referral signup bonus",
        });

        return created;
      },
      [earnerId]
    );

    if (!commission) return null;

    await prisma.notification
      .create({
        data: {
          userId: earnerId,
          channel: "IN_APP",
          title: "Referral bonus",
          body: `₦${bonus.toLocaleString("en-NG")} credited to commission wallet`,
        },
      })
      .catch(() => {});
    await invalidate(CacheTags.notifications(earnerId), true).catch(() => {});

    return commission;
  } catch (err) {
    if (isUniqueConstraintError(err)) return null;
    console.error("[commissions] maybeSignupBonus failed", err);
    return null;
  }
}

/**
 * Purchase commission: % of referred user's delivered purchase for N months.
 */
export async function awardPurchaseCommission(opts: {
  buyerId: string;
  amount: number;
  transactionId: string;
}) {
  if (!Number.isFinite(opts.amount) || opts.amount <= 0) return null;

  const buyer = await prisma.user.findUnique({
    where: { id: opts.buyerId },
    select: { id: true, referredById: true, createdAt: true, isActive: true },
  });
  if (!buyer?.isActive || !buyer.referredById || buyer.referredById === buyer.id) {
    return null;
  }

  const referrer = await prisma.user.findUnique({
    where: { id: buyer.referredById },
    select: { id: true, isActive: true },
  });
  if (!referrer?.isActive) return null;

  const windowMonths = await getSettingNumber("referral.window_months");
  const windowMs = windowMonths * 30 * 24 * 60 * 60 * 1000;
  if (Date.now() - buyer.createdAt.getTime() > windowMs) return null;

  const bps = await getSettingNumber("referral.purchase_pct_bps");
  if (!Number.isFinite(bps) || bps <= 0) return null;

  const amount = Math.round(((opts.amount * bps) / 10_000) * 100) / 100;
  if (!Number.isFinite(amount) || amount < 0.01) return null;

  const earnerId = referrer.id;

  try {
    return await runWalletTransaction(
      async (tx) => {
        const existing = await tx.commission.findFirst({
          where: {
            transactionId: opts.transactionId,
            kind: "PURCHASE_PCT",
          },
        });
        if (existing) return null;

        const created = await tx.commission.create({
          data: {
            earnerId,
            sourceUserId: buyer.id,
            transactionId: opts.transactionId,
            kind: "PURCHASE_PCT",
            amount,
            rateBps: bps,
          },
        });

        await creditWalletInTx(tx, {
          userId: earnerId,
          amount,
          kind: "COMMISSION",
          transactionId: opts.transactionId,
          memo: `Referral purchase ${bps / 100}%`,
        });

        return created;
      },
      [earnerId]
    );
  } catch (err) {
    if (isUniqueConstraintError(err)) return null;
    console.error("[commissions] awardPurchaseCommission failed", err);
    return null;
  }
}

/**
 * Claw back purchase commission and buyer lifetimeVolume when an admin
 * refunds a previously DELIVERED purchase (must run inside caller tx).
 */
export async function reversePurchaseCommissionAndVolumeInTx(
  tx: TxClient,
  opts: {
    transactionId: string;
    buyerId: string | null;
    amount: number;
  }
): Promise<string[]> {
  const affectedUsers: string[] = [];

  if (opts.buyerId && Number.isFinite(opts.amount) && opts.amount > 0) {
    const buyer = await tx.user.findUnique({
      where: { id: opts.buyerId },
      select: { lifetimeVolume: true },
    });
    if (buyer) {
      const nextVol = Math.max(0, Number(buyer.lifetimeVolume) - opts.amount);
      await tx.user.update({
        where: { id: opts.buyerId },
        data: { lifetimeVolume: nextVol },
      });
      affectedUsers.push(opts.buyerId);
    }
  }

  const commissions = await tx.commission.findMany({
    where: {
      transactionId: opts.transactionId,
      kind: "PURCHASE_PCT",
    },
  });

  for (const c of commissions) {
    const amt = Number(c.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;
    const commWallet = await tx.wallet.findUnique({
      where: { userId_kind: { userId: c.earnerId, kind: "COMMISSION" } },
    });
    if (!commWallet) continue;
    const clawback = Math.min(amt, Math.max(0, Number(commWallet.balance)));
    if (clawback >= 0.01) {
      await debitWalletInTx(tx, {
        userId: c.earnerId,
        amount: clawback,
        kind: "COMMISSION",
        transactionId: opts.transactionId,
        memo: "Commission clawback (dispute refund)",
      });
      affectedUsers.push(c.earnerId);
    }
  }

  return affectedUsers;
}

/** Bump lifetime volume and atomically promote USER → AGENT on threshold cross. */
export async function trackVolumeAndMaybePromote(opts: {
  userId: string;
  amount: number;
}) {
  if (!Number.isFinite(opts.amount) || opts.amount <= 0) {
    return { promoted: false, role: "USER", volume: 0 };
  }

  const user = await prisma.user.update({
    where: { id: opts.userId },
    data: { lifetimeVolume: { increment: opts.amount } },
  });

  const threshold = Math.max(
    1_000,
    await getSettingNumber("agent.volume_threshold_ngn")
  );
  const volume = Number(user.lifetimeVolume);

  if (volume >= threshold && user.role === "USER" && !user.agentSince) {
    const updated = await prisma.user.updateMany({
      where: { id: user.id, role: "USER", agentSince: null },
      data: {
        role: "AGENT",
        agentSince: new Date(),
      },
    });
    if (updated.count === 1) {
      await prisma.notification
        .create({
          data: {
            userId: user.id,
            channel: "IN_APP",
            title: "Agent tier unlocked",
            body: `Lifetime volume ₦${volume.toLocaleString("en-NG")} — wholesale rates & API access enabled`,
          },
        })
        .catch(() => {});
      await invalidate(CacheTags.notifications(user.id), true).catch(() => {});
      return { promoted: true, role: "AGENT" as const, volume };
    }
  }

  return { promoted: false, role: user.role, volume };
}

export function isAgentRole(role: string) {
  return role === "AGENT" || role === "ADMIN" || role === "SUPER_ADMIN";
}
