import "server-only";

import type { Prisma } from "@prisma/client";
import { revokeAllUserSessions } from "@/lib/auth/session";
import { writeAudit } from "@/lib/audit";
import { CacheKeys, CacheTags, invalidate } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { formatNaira } from "@/lib/money";
import { withUserLocked } from "@/lib/user-lock";

/** Less than the smallest thing that can be bought or sent: such a rest may stay behind. */
const SMALLEST_USE_NGN = 50;

export type ClosingState = {
  /** What is left in both wallets, in naira. */
  left: number;
  /** Why the account cannot be closed yet, in the customer's words. */
  blocked: string | null;
};

async function stateIn(tx: Prisma.TransactionClient, userId: string): Promise<ClosingState> {
  const [wallets, openOrders, openDisputes] = await Promise.all([
    tx.wallet.findMany({ where: { userId }, select: { balance: true } }),
    tx.transaction.count({
      // A deposit that was started and never paid must not hold anybody here.
      where: { userId, service: { not: "WALLET_FUND" }, status: { in: ["PENDING", "PROCESSING"] } },
    }),
    tx.dispute.count({ where: { userId, status: { in: ["OPEN", "INVESTIGATING"] } } }),
  ]);
  const left = wallets.reduce((sum, wallet) => sum + Number(wallet.balance), 0);
  const blocked =
    openOrders > 0
      ? "An order is still on its way. Wait until it is finished, then close your account."
      : openDisputes > 0
        ? "We are still looking into an order you reported. Wait for our answer, then close your account."
        : left >= SMALLEST_USE_NGN
          ? `You still have ${formatNaira(left)}. Use it or send it to somebody first.`
          : null;
  return { left, blocked };
}

export const closingState = (userId: string) => stateIn(prisma, userId);

/**
 * Closes the account for good. Everything that says who the customer was goes, and the phone
 * number is free again. Orders, wallet movements and identity checks stay, as the law asks
 * (privacy policy, "Retention and deletion"). So does the bank account number: money that
 * somebody still sends there must be found again, not get lost.
 */
export async function closeAccount(
  userId: string,
  /** The rest the customer has agreed to leave behind. */
  givenUp: number,
  ip: string | null
): Promise<ClosingState> {
  const state = await withUserLocked(userId, async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Wallet" WHERE "userId" = ${userId} ORDER BY "id" FOR UPDATE`;
    const now = await stateIn(tx, userId);
    if (now.blocked) return now;
    if (now.left > givenUp) {
      return { ...now, blocked: "Your balance has just changed. Look at it again first." };
    }

    const { phone, email } = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: { phone: true, email: true },
    });
    await tx.user.update({
      where: { id: userId },
      data: {
        isActive: false,
        phone: `closed:${userId}`,
        phoneLocal: "Closed",
        email: null,
        googleSub: null,
        googleAvatar: null,
        name: null,
        pinHash: null,
        totpSecret: null,
        totpEnabled: false,
      },
    });
    await tx.beneficiary.deleteMany({ where: { userId } });
    await tx.scheduledTopUp.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.identityRetrieval.deleteMany({ where: { userId } });
    await tx.supportTicket.deleteMany({ where: { userId } });
    await tx.apiKey.deleteMany({ where: { userId } });
    await tx.otpChallenge.deleteMany({
      where: { OR: [{ userId }, { phone }, ...(email ? [{ email }] : [])] },
    });
    return now;
  });
  if (state.blocked) return state;

  await revokeAllUserSessions(userId);
  await writeAudit({
    actorId: userId,
    action: "account.close",
    entityType: "User",
    entityId: userId,
    after: { left: state.left },
    ip,
  });
  await invalidate([
    CacheKeys.userProfile(userId),
    CacheKeys.appShell(userId),
    CacheKeys.dashboard(userId),
    CacheKeys.wallet(userId),
    CacheKeys.notifications(userId),
  ]).catch(() => {});
  await invalidate([CacheTags.wallet(userId), CacheTags.notifications(userId)], true).catch(() => {});
  return state;
}
