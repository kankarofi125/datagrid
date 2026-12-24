import { redirect } from "next/navigation";
import { TxService, TxStatus } from "@prisma/client";
import {
  getRequestHostFromHeaders,
  getSession,
} from "@/lib/auth/session";
import { resolveAuthDestination } from "@/lib/domains";
import { prisma } from "@/lib/db";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { formatNaira } from "@/lib/money";
import { NETWORK_LABELS, formatPhoneDisplay, type NetworkCode } from "@/lib/phone";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { carrierDotClass } from "@/components/dashboard/types";
import { lagosDayKey } from "@/components/history/day";
import { cn } from "@/lib/cn";
import { SpendChart } from "./SpendChart";
import { step } from "@/components/layout/motion";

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

type AnalyticsData = Awaited<ReturnType<typeof loadAnalytics>>;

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
    topService: serviceSeries[0]?.label || "No purchases yet",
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

export default async function AnalyticsPage() {
  const [session, host] = await Promise.all([
    getSession(),
    getRequestHostFromHeaders(),
  ]);
  if (!session.userId) redirect(resolveAuthDestination("/login", host));
  const userId = session.userId;
  const analytics = await cached(
    // v2: the cached shape changed (Lagos days, recipients, spend per network).
    `${CacheKeys.userAnalytics(userId)}:v2`,
    () => loadAnalytics(userId),
    {
      ttl: CacheTTL.user,
      staleTtl: 600,
      tags: [CacheTags.wallet(userId)],
    }
  );

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9">
      {/* The app shell shows the visible page title. */}
      <h1 className="sr-only">Spending analytics</h1>
      <AnalyticsContent data={analytics} />
    </div>
  );
}

const STATUS_STYLE: Record<string, { label: string; bar: string }> = {
  DELIVERED: { label: "Delivered", bar: "bg-success" },
  PROCESSING: { label: "Processing", bar: "bg-warning" },
  PENDING: { label: "Pending", bar: "bg-warning-bright" },
  FAILED: { label: "Failed", bar: "bg-danger" },
  REFUNDED: { label: "Refunded", bar: "bg-info" },
  CANCELLED: { label: "Cancelled", bar: "bg-moss-light" },
};

const CARD = "surface rise p-5 lg:p-6";

function AnalyticsContent({ data }: { data: AnalyticsData }) {
  const since = data.memberSince
    ? new Intl.DateTimeFormat("en-NG", { month: "short", year: "numeric" }).format(
        new Date(data.memberSince)
      )
    : null;

  return (
    <div className="space-y-4 lg:space-y-5">
      <p className="rise text-[13px] text-ink/65">
        Data, airtime, electricity, cable and exam pin purchases in the last 30 days.
      </p>

      <div className="grid grid-cols-2 gap-3 lg:gap-5 xl:grid-cols-4">
        <div className="forest-card rise col-span-2 p-5 [--i:1] lg:col-span-1" data-reveal>
          <p className="text-[13px] text-moss-light">Spent successfully</p>
          <p className="num mt-1.5 text-[32px] font-bold leading-tight tracking-[-0.02em] xl:text-[28px] min-[1360px]:text-[32px]">
            {formatNaira(data.spend)}
          </p>
          <p className="mt-1 text-xs text-moss-light">Last 30 days</p>
        </div>
        <Stat
          order={2}
          label="Delivered orders"
          value={data.deliveredOrders.toLocaleString("en-NG")}
          detail={`of ${data.orders.toLocaleString("en-NG")} attempts`}
        />
        <Stat
          order={3}
          label="Success rate"
          value={`${data.successRate.toFixed(1)}%`}
          detail="of completed attempts"
        />
        <Stat
          order={4}
          label="Average order"
          value={formatNaira(data.averageOrder, { compact: true })}
          detail="per delivered order"
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {data.orders === 0 ? (
        <section
          className="surface rise flex flex-col items-center px-6 py-12 text-center [--i:5]"
          data-reveal
        >
          <span className="icon-tile">
            <Icon name="chart" />
          </span>
          <p className="mt-3 text-sm font-semibold text-ink">No purchases in the last 30 days</p>
          <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-ink/65">
            After your next purchase you will see where your money goes and how reliably orders
            are delivered.
          </p>
          <ButtonLink href="/services" className="mt-4">
            Browse services
          </ButtonLink>
        </section>
      ) : (
        <div className="grid items-start gap-4 lg:gap-5 xl:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:space-y-5 xl:col-span-8">
            <section className={CARD} style={step(5)} data-reveal>
              <ChartHeading title="Spend over time" detail="Successful purchases per day" />
              <SpendChart days={data.dailySeries} />
            </section>

            <div className="grid items-start gap-4 sm:grid-cols-2 lg:gap-5">
              <section className={CARD} style={step(6)} data-reveal>
                <ChartHeading title="Split by service" detail="Successful spend" />
                <Bars
                  rows={data.serviceSeries.map((row) => ({
                    key: row.label,
                    label: row.label,
                    value: row.value,
                    color: "bg-chart-1",
                  }))}
                />
              </section>
              <section className={CARD} style={step(6)} data-reveal>
                <ChartHeading title="Split by network" detail="Successful data and airtime" />
                <Bars
                  rows={data.networkSeries.map((row) => ({
                    key: row.key,
                    label: NETWORK_LABELS[row.key as NetworkCode] ?? row.key,
                    value: row.value,
                    note: `${row.orders} ${row.orders === 1 ? "order" : "orders"}`,
                    color: carrierDotClass(row.key) ?? "bg-chart-1",
                  }))}
                />
              </section>
            </div>
          </div>

          <div className="min-w-0 space-y-4 lg:space-y-5 xl:col-span-4">
            {data.recipients.length > 0 && (
              <section className="surface overflow-hidden">
                <div className="rise px-5 pt-5 [--i:5] lg:px-6" data-reveal>
                  <ChartHeading title="Top numbers" detail="Who you buy data and airtime for" />
                </div>
                <ol className="border-t border-line">
                  {data.recipients.map((row, index) => (
                    <li key={row.key} className="rise" style={step(5 + index)} data-reveal>
                      <div className="list-row px-5 lg:px-6">
                        <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full bg-well text-xs font-semibold text-ink">
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="num truncate text-sm font-semibold text-ink">
                            {formatPhoneDisplay(row.key)}
                          </p>
                          <p className="text-xs text-ink/60">
                            {row.orders} {row.orders === 1 ? "order" : "orders"}
                          </p>
                        </div>
                        <span className="num text-sm font-semibold text-ink">
                          {formatNaira(row.value, { compact: true })}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <section className={CARD} style={step(6)} data-reveal>
              <ChartHeading title="Delivery status" detail="All purchase attempts" />
              {/* The legend below carries the same numbers as text. */}
              <div aria-hidden className="h-3 origin-left" data-reveal="line-x">
                <div className="grow-x flex h-full gap-0.5">
                  {data.statusSeries.map((row) => (
                    <span
                      key={row.status}
                      className={cn(
                        "group relative h-full first:rounded-l-full last:rounded-r-full",
                        STATUS_STYLE[row.status]?.bar ?? "bg-info"
                      )}
                      style={{ flexGrow: row.value, flexBasis: 0, minWidth: 6 }}
                    >
                      <span className="num pointer-events-none absolute bottom-full right-0 z-10 mb-1.5 hidden whitespace-nowrap rounded-lg bg-forest px-2.5 py-1.5 text-xs text-white shadow-lift group-first:left-0 group-first:right-auto group-hover:block">
                        {STATUS_STYLE[row.status]?.label ?? row.status}: {row.value}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
              <ul className="mt-3 space-y-2 text-[13px]">
                {data.statusSeries.map((row) => (
                  <li key={row.status} className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className={cn("h-2 w-2 rounded-full", STATUS_STYLE[row.status]?.bar ?? "bg-info")}
                    />
                    <span className="flex-1 text-ink">{STATUS_STYLE[row.status]?.label ?? row.status}</span>
                    <span className="num font-semibold text-ink">{row.value}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className={CARD} style={step(6)} data-reveal>
              <ChartHeading title="Highlights" />
              <dl className="divide-y divide-line text-[13px]">
                <Highlight label="Top service" value={data.topService} />
                <Highlight
                  label="Biggest day"
                  value={
                    data.peakDay
                      ? `${data.peakDay.label} · ${formatNaira(data.peakDay.value, { compact: true })}`
                      : "None yet"
                  }
                />
                <Highlight
                  label="Lifetime volume"
                  value={formatNaira(data.lifetimeVolume, { compact: true })}
                />
                {since && <Highlight label="Member since" value={since} />}
              </dl>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  detail,
  className,
  order,
}: {
  label: string;
  value: string;
  detail: string;
  className?: string;
  /** Place in the page's entrance sequence. */
  order: number;
}) {
  return (
    <div
      className={cn("surface rise min-w-0 p-4 lg:p-5", className)}
      style={step(order)}
      data-reveal
    >
      <p className="text-[13px] text-ink/65">{label}</p>
      <p className="num mt-1.5 text-2xl font-bold leading-tight tracking-[-0.02em] text-ink lg:text-[28px]">
        {value}
      </p>
      <p className="mt-1 text-xs text-ink/60">{detail}</p>
    </div>
  );
}

/** Labelled horizontal bars. Label and amount are real text, so no separate table is needed. */
function Bars({
  rows,
}: {
  rows: { key: string; label: string; value: number; note?: string; color: string }[];
}) {
  if (rows.length === 0) {
    return <p className="text-[13px] text-ink/65">Nothing delivered yet.</p>;
  }
  const max = Math.max(...rows.map((row) => row.value), 1);
  const total = rows.reduce((sum, row) => sum + row.value, 0) || 1;

  return (
    <ul className="space-y-3.5">
      {rows.map((row, index) => {
        const share = Math.round((row.value / total) * 100);
        return (
          <li key={row.key} className="group relative">
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate font-medium text-ink">{row.label}</span>
              <span className="num shrink-0 font-semibold text-ink">
                {formatNaira(row.value, { compact: true })}
              </span>
            </div>
            <div className="mt-1.5 h-2 rounded-full bg-well">
              {/* Two layers: ScrollReveal skips an element that `.grow-x` has at zero width. */}
              <div className="h-full origin-left" data-reveal="line-x">
                <div
                  className={cn("grow-x h-full rounded-full", row.color)}
                  style={{ ...step(3 + index), width: `${Math.max(2, (row.value / max) * 100)}%` }}
                />
              </div>
            </div>
            <p className="num mt-1 text-xs text-ink/60">
              {share}% of total{row.note ? ` · ${row.note}` : ""}
            </p>
            <span
              aria-hidden
              className="num pointer-events-none absolute -top-8 right-0 z-10 hidden whitespace-nowrap rounded-lg bg-forest px-2.5 py-1.5 text-xs text-white shadow-lift group-hover:block"
            >
              {row.label} · {formatNaira(row.value)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Highlight({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-ink/65">{label}</dt>
      <dd className="num min-w-0 text-right font-semibold text-ink">{value}</dd>
    </div>
  );
}

function ChartHeading({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink lg:text-base">{title}</h2>
      {detail && <p className="mt-0.5 text-xs text-ink/60">{detail}</p>}
    </div>
  );
}
