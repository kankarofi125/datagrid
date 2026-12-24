import "server-only";

import { TxService, TxStatus } from "@prisma/client";
import { lagosDayKey } from "@/components/history/day";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { prisma } from "@/lib/db";

const PURCHASE_SERVICES: TxService[] = [
  TxService.DATA,
  TxService.AIRTIME,
  TxService.ELECTRICITY,
  TxService.CABLE,
  TxService.EXAM_PIN,
];
const TERMINAL_STATUSES = new Set<TxStatus>([
  TxStatus.DELIVERED,
  TxStatus.FAILED,
  TxStatus.REFUNDED,
  TxStatus.CANCELLED,
]);

const SERVICE_LABELS: Record<string, string> = {
  DATA: "Data",
  AIRTIME: "Airtime",
  ELECTRICITY: "Electricity",
  CABLE: "Cable TV",
  EXAM_PIN: "Exam pins",
};

const DAY_MS = 86_400_000;

function dayLabel(key: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
  }).format(new Date(`${key}T12:00:00+01:00`));
}

async function loadAnalytics(userId: string) {
  // 30 Nigerian calendar days, today included. Lagos is UTC+1 all year.
  const todayStart = new Date(`${lagosDayKey(new Date())}T00:00:00+01:00`).getTime();
  const since = new Date(todayStart - 29 * DAY_MS);

  const [user, transactions] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { lifetimeVolume: true, createdAt: true },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        service: { in: PURCHASE_SERVICES },
        createdAt: { gte: since },
      },
      orderBy: { createdAt: "asc" },
      select: {
        service: true,
        status: true,
        amount: true,
        networkCode: true,
        phone: true,
        createdAt: true,
      },
    }),
  ]);

  const delivered = transactions.filter((transaction) => transaction.status === TxStatus.DELIVERED);
  const deliveredSpend = delivered.reduce((sum, transaction) => sum + Number(transaction.amount), 0);
  const terminal = transactions.filter((transaction) =>
    TERMINAL_STATUSES.has(transaction.status)
  );
  const successRate = terminal.length
    ? (delivered.length / terminal.length) * 100
    : 0;

  const dailyMap = new Map<string, number>();
  for (let offset = 0; offset < 30; offset += 1) {
    dailyMap.set(lagosDayKey(new Date(since.getTime() + offset * DAY_MS)), 0);
  }

  const serviceMap = new Map<string, number>();
  const networkMap = new Map<string, { value: number; orders: number }>();
  const recipientMap = new Map<string, { value: number; orders: number }>();
  const statusMap = new Map<string, number>();

  const add = (map: typeof networkMap, key: string, amount: number) => {
    const entry = map.get(key) || { value: 0, orders: 0 };
    map.set(key, { value: entry.value + amount, orders: entry.orders + 1 });
  };

  for (const transaction of transactions) {
    statusMap.set(transaction.status, (statusMap.get(transaction.status) || 0) + 1);
    if (transaction.status !== TxStatus.DELIVERED) continue;

    const amount = Number(transaction.amount);
    const day = lagosDayKey(transaction.createdAt);
    dailyMap.set(day, (dailyMap.get(day) || 0) + amount);
    serviceMap.set(transaction.service, (serviceMap.get(transaction.service) || 0) + amount);
    if (transaction.networkCode) add(networkMap, transaction.networkCode, amount);
    // Only data and airtime are sent *to* a number.
    if (
      transaction.phone &&
      (transaction.service === TxService.DATA || transaction.service === TxService.AIRTIME)
    ) {
      add(recipientMap, transaction.phone, amount);
    }
  }

  const bySpend = (map: typeof networkMap) =>
    [...map.entries()]
      .map(([key, entry]) => ({ key, ...entry }))
      .sort((a, b) => b.value - a.value);

  const serviceSeries = [...serviceMap.entries()]
    .map(([service, value]) => ({ label: SERVICE_LABELS[service] || service, value }))
    .sort((a, b) => b.value - a.value);
  const dailySeries = [...dailyMap.entries()].map(([key, value]) => ({
    key,
    label: dayLabel(key),
    value,
  }));
  const peak = [...dailySeries].sort((a, b) => b.value - a.value)[0];

  return {
    spend: deliveredSpend,
    orders: transactions.length,
    deliveredOrders: delivered.length,
    successRate,
    averageOrder: delivered.length ? deliveredSpend / delivered.length : 0,
    lifetimeVolume: Number(user?.lifetimeVolume || 0),
    memberSince: user?.createdAt.toISOString() || null,
    peakDay: peak && peak.value > 0 ? peak : null,
    dailySeries,
    serviceSeries,
    networkSeries: bySpend(networkMap),
    recipients: bySpend(recipientMap).slice(0, 5),
    statusSeries: [...statusMap.entries()]
      .map(([status, value]) => ({ status, value }))
      .sort((a, b) => b.value - a.value),
  };
}

export type Insights = Awaited<ReturnType<typeof loadAnalytics>>;

/** Where the customer's money went in 30 days, for the website and for the phone app. */
export function loadInsights(userId: string): Promise<Insights> {
  return cached(
    // v2: the cached shape changed (Lagos days, recipients, spend per network).
    `${CacheKeys.userAnalytics(userId)}:v2`,
    () => loadAnalytics(userId),
    {
      ttl: CacheTTL.user,
      staleTtl: 600,
      tags: [CacheTags.wallet(userId)],
    }
  );
}
