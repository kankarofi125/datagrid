import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { HistoryViews, type HistoryRow } from "@/components/history/HistoryViews";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";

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

export default async function HistoryPage() {
  const session = await getSession();
  let rows: HistoryRow[] = [];

  if (session.isLoggedIn && session.userId) {
    try {
      const userId = session.userId;
      rows = await cached(
        // v2: rows gained the fields needed for titles and transfer direction.
        `${CacheKeys.history(userId)}:v2`,
        async () => {
          const data = await prisma.transaction.findMany({
            where: { userId },
            orderBy: { createdAt: "desc" },
            take: 50,
          });
          return data.map((transaction) => {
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
          });
        },
        {
          ttl: CacheTTL.user,
          tags: [CacheTags.wallet(userId)],
        }
      );
    } catch {
      /* empty */
    }
  }

  return <HistoryViews rows={rows} />;
}
