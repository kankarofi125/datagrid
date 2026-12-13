import Link from "next/link";
import { DashboardIcon, type DashboardIconName } from "./DashboardIcon";
import { formatNaira } from "@/lib/money";
import type { NetworkCode } from "@/lib/phone";
import { NETWORK_COLORS } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { BalanceWithEye } from "@/components/ui/BalanceEyeToggle";

type Tx = {
  id: string;
  service: string;
  amount: number;
  phone: string | null;
  planId: string | null;
  orderRef?: string;
  status?: string;
};

type Net = {
  code: NetworkCode;
  name: string;
  status: string;
  uptimePct: number;
};

export const DASHBOARD_SERVICES: {
  href: string;
  label: string;
  mono: string;
  blurb: string;
  accent: string;
  icon: DashboardIconName;
  iconClass: string;
}[] = [
  {
    href: "/services?service=data",
    label: "Data",
    mono: "DATA",
    blurb: "SME · Gifting",
    accent: "#0f3b2a",
    icon: "data",
    iconClass: "bg-white/10 text-amber",
  },
  {
    href: "/services?service=airtime",
    label: "Airtime",
    mono: "AIR",
    blurb: "All networks",
    accent: "#9a6316",
    icon: "airtime",
    iconClass: "bg-[#fcebd1] text-[#9a6316]",
  },
  {
    href: "/services?service=electricity",
    label: "Power",
    mono: "KWH",
    blurb: "Instant tokens",
    accent: "#2f6fae",
    icon: "power",
    iconClass: "bg-[#e4eef7] text-[#2f6fae]",
  },
  {
    href: "/services?service=cable",
    label: "Cable TV",
    mono: "TV",
    blurb: "DStv · GOtv",
    accent: "#6e4fb0",
    icon: "cable",
    iconClass: "bg-[#efe9fa] text-[#6e4fb0]",
  },
  {
    href: "/services?service=pins",
    label: "Exam pins",
    mono: "PIN",
    blurb: "WAEC · NECO",
    accent: "#1e8a76",
    icon: "exam",
    iconClass: "bg-[#e1f3ef] text-[#1e8a76]",
  },
];

const MORE_LINKS: {
  href: string;
  label: string;
  description: string;
  icon: DashboardIconName;
}[] = [
  {
    href: "/schedules",
    label: "Scheduled top-ups",
    description: "Automate recurring purchases",
    icon: "calendar",
  },
  {
    href: "/referrals",
    label: "Referrals",
    description: "Invite friends and earn",
    icon: "referrals",
  },
  {
    href: "/agent",
    label: "Agent & API",
    description: "Wholesale rates and developer keys",
    icon: "data",
  },
];

const FALLBACK_NETWORKS: Net[] = [
  { code: "MTN", name: "MTN", status: "OPERATIONAL", uptimePct: 99.7 },
  { code: "GLO", name: "Glo", status: "OPERATIONAL", uptimePct: 99.4 },
  { code: "AIRTEL", name: "Airtel", status: "OPERATIONAL", uptimePct: 99.6 },
  {
    code: "NINEMOBILE",
    name: "9mobile",
    status: "OPERATIONAL",
    uptimePct: 99.2,
  },
];

function repeatHref(tx: Tx) {
  if (tx.service === "DATA") {
    return `/services?service=data&phone=${encodeURIComponent(tx.phone || "")}&planId=${tx.planId || ""}`;
  }
  return `/services?service=airtime&phone=${encodeURIComponent(tx.phone || "")}&amount=${tx.amount}`;
}

function SectionHeading({
  children,
  href,
  linkLabel = "View all",
}: {
  children: React.ReactNode;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-3">
      <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">
        {children}
      </h2>
      {href && (
        <Link
          href={href}
          className="flex min-h-9 items-center text-xs font-semibold text-green"
        >
          {linkLabel} <span aria-hidden className="ml-1">→</span>
        </Link>
      )}
    </div>
  );
}

export function DashboardMobile({
  name,
  balance,
  lastTx,
  networks,
}: {
  name: string;
  balance: number;
  lastTx: Tx[];
  networks: Net[];
}) {
  const networkRows = networks.length ? networks : FALLBACK_NETWORKS;
  const operational = networkRows.filter((n) => n.status === "OPERATIONAL").length;
  const firstName = name.trim().split(/\s+/)[0] || "";

  return (
    <div className="px-3.5 pb-6 pt-3 sm:px-5 sm:pt-4">
      <section className="wallet-card mb-4 overflow-hidden rounded-[18px] border border-white/10 p-3.5 text-paper">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <p className="font-mono-num text-[9px] font-semibold uppercase tracking-[0.15em] text-amber">
              {firstName ? `${firstName} · Main wallet` : "Main wallet"}
            </p>
            <BalanceWithEye
              amount={balance}
              variant="card"
              className="mt-1 text-[1.45rem] text-paper"
              eyeClassName="h-8 w-8 text-paper/80 hover:bg-white/10 hover:text-paper"
            />
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.07] px-2 py-0.5 font-mono-num text-[9px] font-semibold text-paper/85">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-amber" />
            {operational}/{networkRows.length} LIVE
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link
            href="/wallet?action=fund"
            className="pressable flex h-9 items-center justify-center gap-1.5 rounded-xl bg-amber px-3 text-xs font-bold text-[#2c1b02] shadow-[0_10px_20px_-12px_rgba(242,166,61,.95)]"
          >
            <span className="text-sm font-normal leading-none" aria-hidden>+</span>
            Fund wallet
          </Link>
          <Link
            href="/wallet?action=send"
            className="pressable flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/16 bg-white/[0.09] px-3 text-xs font-semibold text-paper transition hover:bg-white/[0.15]"
          >
            Send money
            <span aria-hidden>↗</span>
          </Link>
        </div>
      </section>

      <section className="mb-5">
        <SectionHeading href="/history">Buy again</SectionHeading>
        {lastTx.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink/20 bg-white/70 px-4 py-5 text-center">
            <p className="text-sm font-medium text-ink/70">
              Your quick reorders will appear here.
            </p>
            <Link
              href="/services?service=data"
              className="mt-2.5 inline-flex min-h-10 items-center rounded-xl bg-green/10 px-4 text-xs font-semibold text-green"
            >
              Make your first purchase <span className="ml-1" aria-hidden>→</span>
            </Link>
          </div>
        ) : (
          <div className="no-scrollbar -mx-3.5 flex snap-x gap-2.5 overflow-x-auto px-3.5 pb-1">
            {lastTx.map((transaction) => (
              <Link
                key={transaction.id}
                href={repeatHref(transaction)}
                className="pressable min-w-[162px] snap-start rounded-2xl border border-line bg-white p-3.5 shadow-[0_10px_28px_-24px_rgba(14,33,26,.75)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-green/10 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold tracking-wider text-green">
                    {transaction.service}
                  </span>
                  <span className="font-mono-num text-[10px] font-semibold text-ink/45">
                    Repeat ↗
                  </span>
                </div>
                <p className="font-mono-num mt-2.5 text-lg font-semibold tabular-nums text-ink">
                  {formatNaira(transaction.amount, { compact: true })}
                </p>
                <p className="mt-0.5 truncate font-mono-num text-xs text-ink/55">
                  {transaction.phone || "Delivered order"}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="mb-5">
        <SectionHeading href="/services" linkLabel="All services">
          Services
        </SectionHeading>
        <div className="grid grid-cols-2 gap-2.5">
          {DASHBOARD_SERVICES.map((service, index) => (
            <Link
              key={service.href}
              href={service.href}
              className={cn(
                "pressable relative overflow-hidden rounded-[18px] border p-4 shadow-[0_12px_30px_-26px_rgba(14,33,26,.8)] transition hover:border-green/35",
                index === 0
                  ? "wallet-card col-span-2 flex items-center justify-between gap-3 border-green-deep text-paper"
                  : "min-h-[124px] border-line bg-white text-ink"
              )}
            >
              {index === 0 ? (
                <>
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                        service.iconClass
                      )}
                    >
                      <DashboardIcon name={service.icon} className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-bold">{service.label} bundles</p>
                        <span className="rounded-md bg-amber px-1.5 py-0.5 font-mono-num text-[9px] font-bold uppercase tracking-wide text-[#2c1b02]">
                          Most used
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-paper/75">
                        {service.blurb} · MTN, Airtel, Glo, 9mobile
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-num shrink-0 text-base text-amber" aria-hidden>
                    →
                  </span>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-xl",
                        service.iconClass
                      )}
                    >
                      <DashboardIcon name={service.icon} className="h-4 w-4" />
                    </span>
                    <span className="font-mono-num text-[10px] font-semibold tracking-[0.12em] text-ink/42">
                      {service.mono}
                    </span>
                  </div>
                  <div className="mt-4">
                    <p className="text-[15px] font-bold text-ink">{service.label}</p>
                    <p className="mt-0.5 text-xs text-ink/58">{service.blurb}</p>
                  </div>
                </>
              )}
            </Link>
          ))}
        </div>
      </section>

      <section className="mb-5 rounded-[18px] border border-line bg-white p-4 shadow-[0_12px_32px_-28px_rgba(14,33,26,.8)]">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">
            Network status
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-green/10 px-2 py-0.5 font-mono-num text-[10px] font-semibold tracking-wider text-green">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-green" />
            LIVE
          </span>
        </div>
        <ul className="grid grid-cols-2 gap-2">
          {networkRows.map((network) => (
            <li
              key={network.code}
              className="flex items-center justify-between rounded-xl border border-line/80 bg-paper/70 px-3 py-2.5"
            >
              <span className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      network.status === "OPERATIONAL"
                        ? NETWORK_COLORS[network.code]
                        : "#e5484d",
                  }}
                />
                <span className="truncate">{network.name}</span>
              </span>
              <span className="font-mono-num shrink-0 text-[11px] font-medium tabular-nums text-ink/60">
                {Number(network.uptimePct).toFixed(1)}%
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <SectionHeading>More</SectionHeading>
        <div className="overflow-hidden rounded-[18px] border border-line bg-white shadow-[0_12px_32px_-28px_rgba(14,33,26,.8)]">
          {MORE_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-[56px] items-center gap-3 border-t border-line px-4 first:border-t-0 active:bg-paper"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paper text-green-deep">
                <DashboardIcon name={item.icon} className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{item.label}</span>
                <span className="block truncate text-xs text-ink/55">
                  {item.description}
                </span>
              </span>
              <span className="font-mono-num text-sm text-ink/38" aria-hidden>→</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
