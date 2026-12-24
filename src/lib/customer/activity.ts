import "server-only";

import type { Transaction } from "@prisma/client";
import type { HistoryRow } from "@/components/history/HistoryViews";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { prisma } from "@/lib/db";

const PAGE = 50;

/** Transfer direction, counterparty and plan name live in the JSON `meta` column. */
function readMeta(raw: string | null) {
  let meta: Record<string, unknown> = {};
  try {
    meta = raw ? JSON.parse(raw) : {};
  } catch {
    meta = {};
  }
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  const incoming = meta.direction === "IN";
  return {
    incoming,
    planName: text(meta.planName),
    counterparty: text(incoming ? meta.fromName : meta.toName),
  };
}

function toRow(transaction: Transaction): HistoryRow {
  const meta = readMeta(transaction.meta);
  return {
    id: transaction.id,
    orderRef: transaction.orderRef,
    service: transaction.service,
    status: transaction.status,
    amount: Number(transaction.amount),
    phone: transaction.phone,
    networkCode: transaction.networkCode,
    planId: transaction.planId,
    planName: meta.planName,
    meterNumber: transaction.meterNumber,
    smartCardNumber: transaction.smartCardNumber,
    customerName:
      transaction.service === "WALLET_TRANSFER"
        ? meta.counterparty
        : transaction.customerName,
    incoming: meta.incoming,
    createdAt: transaction.createdAt.toISOString(),
  };
}

/** The customer's newest orders, for the website and for the phone app. */
export function loadActivity(userId: string): Promise<HistoryRow[]> {
  return cached(
    // v2: rows gained the fields needed for titles and transfer direction.
    `${CacheKeys.history(userId)}:v2`,
    () => loadActivityPage(userId),
    { ttl: CacheTTL.user, tags: [CacheTags.wallet(userId)] }
  );
}

/** Fifty orders, the ones made before the order `after` if there is one. */
export async function loadActivityPage(userId: string, after?: string): Promise<HistoryRow[]> {
  // Somebody else's order is no place to go on from.
  const from = after
    ? await prisma.transaction.findFirst({ where: { id: after, userId }, select: { id: true } })
    : null;
  if (after && !from) return [];
  const rows = await prisma.transaction.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE,
    ...(from ? { cursor: { id: from.id }, skip: 1 } : {}),
  });
  return rows.map(toRow);
}

/** A full page may have more behind it. */
export const hasMore = (rows: HistoryRow[]) => rows.length === PAGE;
