import { redirect } from "next/navigation";
import {
  getRequestHostFromHeaders,
  getSession,
} from "@/lib/auth/session";
import { resolveAuthDestination } from "@/lib/domains";
import { loadInsights, type Insights } from "@/lib/customer/insights";
import { formatNaira } from "@/lib/money";
import { NETWORK_LABELS, formatPhoneDisplay, type NetworkCode } from "@/lib/phone";
import { ButtonLink } from "@/components/ui/Button";
import { Glyph } from "@/components/ui/Glyph";
import { CardTitle } from "@/components/dashboard/shared";
import { PageShell } from "@/components/motion/PageChrome";
import { carrierDotClass } from "@/components/dashboard/types";
import { cn } from "@/lib/cn";
import { SpendChart } from "./SpendChart";
import { step } from "@/components/layout/motion";

export default async function AnalyticsPage() {
  const [session, host] = await Promise.all([
    getSession(),
    getRequestHostFromHeaders(),
  ]);
  if (!session.userId) redirect(resolveAuthDestination("/login", host));
  const analytics = await loadInsights(session.userId);

  return (
    <PageShell>
      {/* The app shell shows the visible page title. */}
      <h1 className="sr-only">Spending insights</h1>
      <AnalyticsContent data={analytics} />
    </PageShell>
  );
}

const STATUS_STYLE: Record<string, { label: string; bar: string }> = {
  DELIVERED: { label: "Delivered", bar: "bg-success" },
  PROCESSING: { label: "Processing", bar: "bg-info" },
  PENDING: { label: "Pending", bar: "bg-info-bright" },
  FAILED: { label: "Failed", bar: "bg-danger" },
  REFUNDED: { label: "Refunded", bar: "bg-warning" },
  CANCELLED: { label: "Cancelled", bar: "bg-moss-light" },
};

const TILE = "surface rise min-w-0 p-5 lg:p-6";

function AnalyticsContent({ data }: { data: Insights }) {
  const since = data.memberSince
    ? new Intl.DateTimeFormat("en-NG", { month: "long", year: "numeric" }).format(
        new Date(data.memberSince)
      )
    : null;

  if (data.orders === 0) {
    return (
      <section className="forest-card grid-mark rise flex min-h-80 flex-col justify-between gap-8 p-6 lg:min-h-[28rem] lg:p-9">
        <Glyph name="insights" size={48} cut="var(--forest)" />
        <div>
          <h2 className="display max-w-[12em] text-[2rem] lg:text-[3.25rem]">Nothing bought in the last 30 days</h2>
          <p className="mt-3 max-w-md text-base leading-normal text-ink/72">
            After your next purchase you will see where your money goes.
          </p>
          <ButtonLink href="/services" size="lg" className="mt-6">
            Buy something
          </ButtonLink>
        </div>
      </section>
    );
  }

  return (
    <div className="bento grid-cols-1 sm:grid-cols-2 xl:grid-cols-12">
      <section className="forest-card rise min-w-0 p-5 sm:col-span-2 lg:p-7 xl:col-span-8" data-reveal>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <h2 className="text-[15px] font-semibold text-moss">Spent in 30 days</h2>
            <p className="display num mt-2 text-[clamp(2.25rem,10vw,4rem)]">{formatNaira(data.spend)}</p>
          </div>
          {data.peakDay && (
            <p className="text-sm text-ink/72">
              Most on {data.peakDay.label}:{" "}
              <span className="num font-bold text-ink">{formatNaira(data.peakDay.value, { compact: true })}</span>
            </p>
          )}
        </div>
        <SpendChart days={data.dailySeries} />
      </section>

      <div className="contents xl:col-span-4 xl:flex xl:flex-col xl:gap-gutter">
        <section className={cn(TILE, "xl:flex-1")} style={step(1)} data-reveal>
          <CardTitle>Orders</CardTitle>
          <p className="display num mt-2 text-[2.5rem] text-ink">
            {data.deliveredOrders.toLocaleString("en-NG")}
            <span className="text-ink/65"> of {data.orders.toLocaleString("en-NG")}</span>
          </p>
          <p className="mt-1 text-sm text-ink/72">
            delivered, <span className="num">{data.successRate.toFixed(1)}%</span> of finished orders
          </p>
          {/* The list below carries the same numbers as text. */}
          <div aria-hidden className="mt-5 h-4 origin-left" data-reveal="line-x">
            <div className="grow-x flex h-full gap-1">
              {data.statusSeries.map((row) => (
                <span
                  key={row.status}
                  title={`${STATUS_STYLE[row.status]?.label ?? row.status}: ${row.value}`}
                  className={cn("h-full rounded-[5px]", STATUS_STYLE[row.status]?.bar ?? "bg-info")}
                  style={{ flexGrow: row.value, flexBasis: 0, minWidth: 8 }}
                />
              ))}
            </div>
          </div>
          <ul className="mt-3.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
            {data.statusSeries.map((row) => (
              <li key={row.status} className="flex items-center gap-2">
                <span
                  aria-hidden
                  className={cn("h-2.5 w-2.5 rounded-[3px]", STATUS_STYLE[row.status]?.bar ?? "bg-info")}
                />
                <span className="text-ink/80">{STATUS_STYLE[row.status]?.label ?? row.status}</span>
                <span className="num font-bold text-ink">{row.value}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="moss-panel rise min-w-0 p-5 lg:p-6" style={step(2)} data-reveal>
          <h2 className="text-[17px] font-bold tracking-[-0.02em]">Average order</h2>
          <p className="display num mt-2 text-[2.5rem]">{formatNaira(data.averageOrder, { compact: true })}</p>
          {data.lifetimeVolume > 0 && (
            <p className="mt-1 text-sm text-ink/80">
              <span className="num">{formatNaira(data.lifetimeVolume, { compact: true })}</span> in all
              {since && <> since {since}</>}
            </p>
          )}
        </section>
      </div>

      <section className={cn(TILE, "xl:col-span-4")} style={step(3)} data-reveal>
        <CardTitle>What you buy</CardTitle>
        <Bars
          rows={data.serviceSeries.map((row) => ({
            key: row.label,
            label: row.label,
            value: row.value,
            color: "bg-chart-1",
          }))}
        />
      </section>

      <section className={cn(TILE, "xl:col-span-4")} style={step(4)} data-reveal>
        <CardTitle>Networks</CardTitle>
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

      {data.recipients.length > 0 && (
        <section className="surface rise min-w-0 overflow-hidden pb-2 pt-5 sm:col-span-2 lg:pt-6 xl:col-span-4" style={step(5)} data-reveal>
          <div className="px-5 lg:px-6">
            <CardTitle>Who you buy for</CardTitle>
          </div>
          <ol className="mt-2">
            {data.recipients.map((row) => (
              <li key={row.key}>
                <div className="list-row min-h-15! px-5 lg:px-6">
                  <div className="min-w-0 flex-1">
                    <p className="num truncate text-[15px] font-semibold text-ink">{formatPhoneDisplay(row.key)}</p>
                    <p className="num text-[13px] text-ink/65">
                      {row.orders} {row.orders === 1 ? "order" : "orders"}
                    </p>
                  </div>
                  <span className="num text-[15px] font-bold text-ink">{formatNaira(row.value, { compact: true })}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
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
    return <p className="mt-3 text-sm text-ink/72">Nothing delivered yet.</p>;
  }
  const max = Math.max(...rows.map((row) => row.value), 1);
  const total = rows.reduce((sum, row) => sum + row.value, 0) || 1;

  return (
    <ul className="mt-4 space-y-4">
      {rows.map((row, index) => {
        const share = Math.round((row.value / total) * 100);
        return (
          <li key={row.key}>
            <div className="flex items-baseline justify-between gap-3 text-[15px]">
              <span className="min-w-0 truncate font-semibold text-ink">{row.label}</span>
              <span className="num shrink-0 font-bold text-ink">{formatNaira(row.value, { compact: true })}</span>
            </div>
            <div className="mt-2 h-4 rounded-[5px] bg-well">
              {/* Two layers: ScrollReveal skips an element that `.grow-x` has at zero width. */}
              <div className="h-full origin-left" data-reveal="line-x">
                <div
                  className={cn("grow-x h-full rounded-[5px]", row.color)}
                  style={{ ...step(3 + index), width: `${Math.max(4, (row.value / max) * 100)}%` }}
                />
              </div>
            </div>
            <p className="num mt-1 text-[13px] text-ink/65">
              {share}%{row.note ? `, ${row.note}` : ""}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
