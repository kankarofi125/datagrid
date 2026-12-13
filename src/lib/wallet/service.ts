import { prisma } from "@/lib/db";
import { toKoboInt } from "@/lib/money";
import type { Prisma, WalletKind } from "@prisma/client";
import { CacheTags, invalidate } from "@/lib/cache";

export class WalletError extends Error {
  constructor(
    message: string,
    public code: "INSUFFICIENT" | "NOT_FOUND" | "CONFLICT" | "INVALID"
  ) {
    super(message);
    this.name = "WalletError";
  }
}

export type TxClient = Prisma.TransactionClient;

const MAX_OCC_RETRIES = 4;

async function withOccRetry<T>(fn: () => Promise<T>): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof WalletError && e.code === "CONFLICT" && attempt < MAX_OCC_RETRIES) {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 15 * attempt));
        continue;
      }
      throw e;
    }
  }
}

export async function getMainWallet(userId: string) {
  return prisma.wallet.upsert({
    where: { userId_kind: { userId, kind: "MAIN" } },
    update: {},
    create: { userId, kind: "MAIN", balance: 0 },
  });
}

export async function getWalletBalance(userId: string, kind: WalletKind = "MAIN") {
  const wallet = await prisma.wallet.findUnique({
    where: { userId_kind: { userId, kind } },
  });
  return Number(wallet?.balance ?? 0);
}

export async function invalidateWalletCache(userId: string) {
  try {
    await invalidate(CacheTags.wallet(userId), true);
  } catch {
    // Wallet writes must not fail because an optional cache is unavailable.
  }
}

function assertPositiveKobo(amount: number): { kobo: number; naira: number } {
  const kobo = toKoboInt(amount);
  if (!Number.isFinite(kobo) || kobo <= 0) {
    throw new WalletError("Amount must be a finite positive number", "INVALID");
  }
  return { kobo, naira: kobo / 100 };
}

async function applyLedger(
  tx: TxClient,
  opts: {
    walletId: string;
    version: number;
    direction: "CREDIT" | "DEBIT";
    amount: number;
    balanceAfter: number;
    transactionId?: string;
    memo?: string;
  }
) {
  const updated = await tx.wallet.updateMany({
    where: { id: opts.walletId, version: opts.version },
    data: {
      balance: opts.balanceAfter,
      version: { increment: 1 },
    },
  });
  if (updated.count !== 1) {
    throw new WalletError("Wallet was updated concurrently — retry", "CONFLICT");
  }
  await tx.walletLedger.create({
    data: {
      walletId: opts.walletId,
      direction: opts.direction,
      amount: opts.amount,
      balanceAfter: opts.balanceAfter,
      transactionId: opts.transactionId,
      memo: opts.memo,
    },
  });
}

/** Credit wallet inside a caller-managed Prisma transaction. */
export async function creditWalletInTx(
  tx: TxClient,
  opts: {
    userId: string;
    amount: number;
    transactionId?: string;
    memo?: string;
    kind?: WalletKind;
  }
): Promise<number> {
  const { kobo, naira } = assertPositiveKobo(opts.amount);
  const kind = opts.kind || "MAIN";

  const wallet = await tx.wallet.upsert({
    where: { userId_kind: { userId: opts.userId, kind } },
    update: {},
    create: { userId: opts.userId, kind, balance: 0 },
  });

  const currentKobo = toKoboInt(Number(wallet.balance));
  if (!Number.isFinite(currentKobo)) {
    throw new WalletError("Wallet balance invalid", "INVALID");
  }
  const balanceAfter = (currentKobo + kobo) / 100;

  await applyLedger(tx, {
    walletId: wallet.id,
    version: wallet.version,
    direction: "CREDIT",
    amount: naira,
    balanceAfter,
    transactionId: opts.transactionId,
    memo: opts.memo,
  });
  return balanceAfter;
}

/** Debit wallet inside a caller-managed Prisma transaction. */
export async function debitWalletInTx(
  tx: TxClient,
  opts: {
    userId: string;
    amount: number;
    transactionId?: string;
    memo?: string;
    kind?: WalletKind;
    allowNegative?: boolean;
  }
): Promise<number> {
  const { kobo, naira } = assertPositiveKobo(opts.amount);
  const kind = opts.kind || "MAIN";

  const wallet = await tx.wallet.findUnique({
    where: { userId_kind: { userId: opts.userId, kind } },
  });
  if (!wallet) throw new WalletError("Wallet not found", "NOT_FOUND");

  const currentKobo = toKoboInt(Number(wallet.balance));
  if (!Number.isFinite(currentKobo)) {
    throw new WalletError("Wallet balance invalid", "INVALID");
  }
  if (!opts.allowNegative && currentKobo < kobo) {
    const currentNaira = currentKobo / 100;
    throw new WalletError(
      `Insufficient balance. Need ₦${naira.toLocaleString("en-NG")}, have ₦${currentNaira.toLocaleString("en-NG")}`,
      "INSUFFICIENT"
    );
  }
  const balanceAfter = (currentKobo - kobo) / 100;

  await applyLedger(tx, {
    walletId: wallet.id,
    version: wallet.version,
    direction: "DEBIT",
    amount: naira,
    balanceAfter,
    transactionId: opts.transactionId,
    memo: opts.memo,
  });
  return balanceAfter;
}

/** Credit wallet (funding, refunds, commissions) with bounded OCC retry. */
export async function creditWallet(opts: {
  userId: string;
  amount: number;
  transactionId?: string;
  memo?: string;
  kind?: WalletKind;
}) {
  assertPositiveKobo(opts.amount);
  const balance = await withOccRetry(() =>
    prisma.$transaction((tx) => creditWalletInTx(tx, opts))
  );
  await invalidateWalletCache(opts.userId);
  return balance;
}

/** Debit wallet (purchases) with bounded OCC retry. Throws INSUFFICIENT if low. */
export async function debitWallet(opts: {
  userId: string;
  amount: number;
  transactionId?: string;
  memo?: string;
  kind?: WalletKind;
}) {
  assertPositiveKobo(opts.amount);
  const balance = await withOccRetry(() =>
    prisma.$transaction((tx) => debitWalletInTx(tx, opts))
  );
  await invalidateWalletCache(opts.userId);
  return balance;
}

/** Refund after failed VTU — credit back with OCC retry. */
export async function refundToWallet(opts: {
  userId: string;
  amount: number;
  transactionId?: string;
  memo?: string;
}) {
  return creditWallet({
    ...opts,
    memo: opts.memo || "Auto-refund",
  });
}

/** Run an atomic multi-wallet operation inside a single Prisma transaction with OCC retry. */
export async function runWalletTransaction<T>(
  fn: (tx: TxClient) => Promise<T>,
  invalidateUserIds: string[] = []
): Promise<T> {
  const result = await withOccRetry(() => prisma.$transaction(fn));
  const uniqueIds = Array.from(new Set(invalidateUserIds));
  await Promise.all(uniqueIds.map((id) => invalidateWalletCache(id)));
  return result;
}
