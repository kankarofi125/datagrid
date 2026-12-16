import { adminGate } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";

export const dynamic = "force-dynamic";

const VTU_SERVICES = new Set([
  "DATA",
  "AIRTIME",
  "ELECTRICITY",
  "CABLE",
  "EXAM_PIN",
  "BETTING",
]);

function parseJsonObj(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/**
 * Full customer dossier for the Admin Users inspection modal:
 * basic details, wallet balances & ledger, dedicated virtual accounts & KYC,
 * and scrollable transaction history.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await adminGate();
  if (error) return error;

  const { id } = await context.params;
  const userId = String(id || "").trim();
  if (!userId) {
    return privateJson({ error: "User id required" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      phone: true,
      phoneLocal: true,
      email: true,
      username: true,
      role: true,
      isActive: true,
      kycTier: true,
      kycStatus: true,
      referralCode: true,
      pinHash: true,
      totpEnabled: true,
      googleSub: true,
      agentSince: true,
      lifetimeVolume: true,
      lastLoginAt: true,
      createdAt: true,
      referredBy: {
        select: { id: true, name: true, phoneLocal: true },
      },
      wallets: {
        select: {
          id: true,
          kind: true,
          balance: true,
          currency: true,
          updatedAt: true,
        },
      },
      virtualAccounts: {
        orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          provider: true,
          accountNumber: true,
          bankName: true,
          accountName: true,
          providerRef: true,
          isActive: true,
          createdAt: true,
        },
      },
      kycDocuments: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          tier: true,
          docType: true,
          status: true,
          reviewNote: true,
          payload: true,
          createdAt: true,
        },
      },
      _count: {
        select: {
          transactions: true,
          referrals: true,
          beneficiaries: true,
          schedules: true,
          disputes: true,
          tickets: true,
          apiKeys: true,
        },
      },
    },
  });

  if (!user) {
    return privateJson({ error: "User not found" }, { status: 404 });
  }

  const mainWallet = user.wallets.find((w) => w.kind === "MAIN");
  const commissionWallet = user.wallets.find((w) => w.kind === "COMMISSION");

  const [transactions, ledger, depositAgg, spendAgg, statusAgg] =
    await Promise.all([
      prisma.transaction.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 60,
        include: {
          provider: { select: { code: true } },
          plan: { select: { name: true } },
        },
      }),
      mainWallet
        ? prisma.walletLedger.findMany({
            where: { walletId: mainWallet.id },
            orderBy: { createdAt: "desc" },
            take: 30,
          })
        : Promise.resolve([]),
      prisma.transaction.aggregate({
        where: {
          userId,
          service: "WALLET_FUND",
          status: "DELIVERED",
        },
        _sum: { amount: true },
        _count: { id: true },
      }),
      prisma.transaction.aggregate({
        where: {
          userId,
          service: { in: ["DATA", "AIRTIME", "ELECTRICITY", "CABLE", "EXAM_PIN"] },
          status: "DELIVERED",
        },
        _sum: { amount: true, cost: true },
        _count: { id: true },
      }),
      prisma.transaction.groupBy({
        by: ["status"],
        where: { userId },
        _count: { id: true },
      }),
    ]);

  const statusCounts = Object.fromEntries(
    statusAgg.map((row) => [row.status, row._count.id])
  );

  const totalSpent = Number(spendAgg._sum.amount ?? 0);
  const totalCost = Number(spendAgg._sum.cost ?? 0);
  const totalProfit =
    spendAgg._sum.cost != null
      ? Math.round((totalSpent - totalCost) * 100) / 100
      : null;

  return privateJson({
    user: {
      id: user.id,
      name: user.name,
      phone: user.phoneLocal,
      phoneE164: user.phone,
      email: user.email,
      username: user.username,
      role: user.role,
      isActive: user.isActive,
      kycTier: user.kycTier,
      kycStatus: user.kycStatus,
      referralCode: user.referralCode,
      referredBy: user.referredBy,
      hasPin: Boolean(user.pinHash),
      totpEnabled: user.totpEnabled,
      googleLinked: Boolean(user.googleSub),
      agentSince: user.agentSince?.toISOString() ?? null,
      lifetimeVolume: Number(user.lifetimeVolume),
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      counts: user._count,
    },
    wallets: {
      mainBalance: Number(mainWallet?.balance ?? 0),
      commissionBalance: Number(commissionWallet?.balance ?? 0),
      currency: mainWallet?.currency ?? "NGN",
      updatedAt: mainWallet?.updatedAt.toISOString() ?? null,
      totalDeposited: Number(depositAgg._sum.amount ?? 0),
      depositCount: depositAgg._count.id,
      totalSpent,
      vtuOrderCount: spendAgg._count.id,
      totalProfit,
      statusCounts,
      ledger: ledger.map((l) => ({
        id: l.id,
        direction: l.direction,
        amount: Number(l.amount),
        balanceAfter: Number(l.balanceAfter),
        memo: l.memo,
        createdAt: l.createdAt.toISOString(),
      })),
    },
    virtualAccounts: user.virtualAccounts.map((va) => ({
      id: va.id,
      provider: va.provider,
      accountNumber: va.accountNumber,
      bankName: va.bankName,
      accountName: va.accountName,
      providerRef: va.providerRef,
      isActive: va.isActive,
      createdAt: va.createdAt.toISOString(),
    })),
    kycDocuments: user.kycDocuments.map((doc) => {
      const parsed = parseJsonObj(doc.payload);
      return {
        id: doc.id,
        tier: doc.tier,
        docType: doc.docType,
        status: doc.status,
        reviewNote: doc.reviewNote,
        masked: typeof parsed.masked === "string" ? parsed.masked : null,
        provider: typeof parsed.provider === "string" ? parsed.provider : null,
        accountNumber:
          typeof parsed.accountNumber === "string" ? parsed.accountNumber : null,
        createdAt: doc.createdAt.toISOString(),
      };
    }),
    transactions: transactions.map((tx) => {
      const amount = Number(tx.amount);
      const cost = tx.cost != null ? Number(tx.cost) : null;
      const isVtuDelivered =
        tx.status === "DELIVERED" && VTU_SERVICES.has(tx.service);
      const profit = isVtuDelivered
        ? Math.round((amount - (cost ?? amount)) * 100) / 100
        : null;
      const meta = parseJsonObj(tx.meta);
      const providerMeta = parseJsonObj(tx.providerMeta);
      const planLabel =
        (typeof meta.planName === "string" && meta.planName.trim()) ||
        tx.plan?.name ||
        tx.packageCode ||
        null;
      const wholesaler =
        (typeof providerMeta.engineProvider === "string" &&
          providerMeta.engineProvider.trim()) ||
        tx.fundingProvider ||
        tx.provider?.code ||
        null;

      return {
        id: tx.id,
        orderRef: tx.orderRef,
        service: tx.service,
        status: tx.status,
        amount,
        cost,
        profit,
        recipient: tx.phone || tx.meterNumber || tx.smartCardNumber || null,
        networkCode: tx.networkCode,
        planLabel,
        wholesaler,
        createdAt: tx.createdAt.toISOString(),
        deliveredAt: tx.deliveredAt?.toISOString() ?? null,
      };
    }),
  });
}
