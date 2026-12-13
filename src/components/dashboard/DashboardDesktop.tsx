import Link from "next/link";
import { DashboardIcon } from "./DashboardIcon";
import { DASHBOARD_SERVICES } from "./DashboardMobile";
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

const FALLBACK_NETWORKS: Net[] = [
  { code: "MTN", name: "MTN", status: "OPERATIONAL", uptimePct: 99.7 },
  { code: "GLO", name: "Glo", status: "OPERATIONAL", uptimePct: 99.4 },
  { code: "AIRTEL", name: "Airtel", status: "OPERATIONAL", uptimePct: 99.6 },
  { code: "NINEMOBILE", name: "9mobile", status: "OPERATIONAL", uptimePct: 99.2 },
];

function repeatHref(transaction: Tx) {
  if (transaction.service === "DATA") {
    return `/services?service=data&phone=${encodeURIComponent(transaction.phone || "")}&planId=${transaction.planId || ""}`;
  }
  return `/services?service=airtime&phone=${encodeURIComponent(transaction.phone || "")}&amount=${transaction.amount}`;
}

export function DashboardDesktop({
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
  const first = name.split(" ")[0] || "Operator";
  const networkRows = networks.length ? networks : FALLBACK_NETWORKS;
  const operational = networkRows.filter((network) => network.status === "OPERATIONAL").length;
  const recentSpend = lastTx.reduce((sum, transaction) => sum + transaction.amount, 0);

  return (
    <div className="px-7 py-7 xl:px-10 xl:py-9">
      <header className="mb-7 flex items-end justify-between gap-6">
        <div>
          <p className="font-mono-num flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-green">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-green" />
            Operator desk
          </p>
          <h1 className="mt-2 text-[34px] font-semibold leading-none tracking-[-0.035em] text-ink xl:text-[40px]">
            Welcome back, {first}.
          </h1>
          <p className="mt-2 text-sm text-ink/50">
            Your wallet, services and delivery network—at a glance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/history"
            className="flex h-11 items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink/65 shadow-sm"
          >
            View transactions
          </Link>
          <Link
            href="/wallet?action=fund"
            className="pressable flex h-11 items-center gap-2 rounded-xl bg-amber px-4 text-sm font-bold text-[#2c1b02] shadow-[0_10px_24px_-16px_rgba(242,166,61,.9)]"
          >
            <span className="text-lg font-normal" aria-hidden>+</span>
            Fund wallet
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-12 gap-5">
        <section className="wallet-card col-span-5 min-h-[286px] overflow-hidden rounded-[24px] border border-white/10 text-paper">
          <div className="flex h-full flex-col p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-amber">
                  Main wallet
                </p>
                <BalanceWithEye
                  amount={balance}
                  className="mt-2.5 text-paper"
                  eyeClassName="text-paper/80 hover:bg-white/12 hover:text-paper"
                />
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-white/[0.08] px-3 py-1 font-mono-num text-[10px] font-semibold tracking-wider text-paper/85">
                <span className="h-1.5 w-1.5 rounded-full bg-[#58d68d]" />
                AVAILABLE
              </span>
            </div>

            <div className="mt-auto grid grid-cols-3 border-y border-white/12 py-4">
              <div>
                <p className="font-mono-num text-[10px] uppercase tracking-wider text-paper/60">
                  Recent spend
                </p>
                <p className="font-mono-num mt-1.5 text-sm font-semibold tabular-nums text-paper">
                  {formatNaira(recentSpend, { compact: true })}
                </p>
              </div>
              <div className="border-x border-white/12 px-4">
                <p className="font-mono-num text-[10px] uppercase tracking-wider text-paper/60">
                  Orders
                </p>
                <p className="font-mono-num mt-1.5 text-sm font-semibold tabular-nums text-paper">
                  {lastTx.length}
                </p>
              </div>
              <div className="pl-4">
                <p className="font-mono-num text-[10px] uppercase tracking-wider text-paper/60">
                  Networks
                </p>
                <p className="font-mono-num mt-1.5 text-sm font-semibold tabular-nums text-paper">
                  {operational}/{networkRows.length} live
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <Link
                href="/wallet?action=fund"
                className="pressable flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber text-sm font-bold text-[#241602] shadow-[0_12px_24px_-14px_rgba(242,166,61,.95)]"
              >
                <span aria-hidden>+</span>
                Fund wallet
              </Link>
              <Link
                href="/wallet?action=send"
                className="pressable flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/16 bg-white/[0.09] text-sm font-semibold text-paper transition hover:bg-white/[0.15]"
              >
                Send money
                <span aria-hidden>↗</span>
              </Link>
            </div>
          </div>
        </section>

        <section className="surface col-span-7 rounded-[24px] p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
                Start a transaction
              </p>
              <p className="mt-0.5 text-sm text-ink/60">Choose a service to continue.</p>
            </div>
            <Link href="/services" className="text-xs font-semibold text-green hover:underline">
              All services →
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {DASHBOARD_SERVICES.map((service, index) => (
              <Link
                key={service.href}
                href={service.href}
                className={cn(
                  "group relative flex min-h-[100px] items-center gap-3 rounded-2xl border p-4 transition duration-200 hover:-translate-y-0.5",
                  index === 0
                    ? "wallet-card col-span-2 justify-between border-green-deep px-5 text-paper"
                    : "border-line bg-[#faf9f5] text-ink hover:border-green/35 hover:bg-white hover:shadow-[0_16px_32px_-24px_rgba(14,33,26,.45)]"
                )}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "flex shrink-0 items-center justify-center rounded-xl",
                      index === 0 ? "h-11 w-11" : "h-10 w-10",
                      service.iconClass
                    )}
                  >
                    <DashboardIcon
                      name={service.icon}
                      className={index === 0 ? "h-5 w-5" : "h-[18px] w-[18px]"}
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="text-sm font-bold">
                        {index === 0 ? `${service.label} bundles` : service.label}
                      </span>
                      {index === 0 && (
                        <span className="rounded-md bg-amber px-1.5 py-0.5 font-mono-num text-[9px] font-bold uppercase tracking-wide text-[#241602]">
                          Most used
                        </span>
                      )}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 block truncate text-xs",
                        index === 0 ? "text-paper/75" : "text-ink/58"
                      )}
                    >
                      {index === 0
                        ? `${service.blurb} · MTN, Airtel, Glo, 9mobile`
                        : service.blurb}
                    </span>
                  </span>
                </span>
                {index === 0 && (
                  <span
                    className="font-mono-num shrink-0 text-base text-amber transition group-hover:translate-x-0.5"
                    aria-hidden
                  >
                    →
                  </span>
                )}
              </Link>
            ))}
          </div>
        </section>

        <section className="surface col-span-8 rounded-[24px] p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
                Buy again
              </p>
              <p className="mt-0.5 text-sm text-ink/60">Repeat a successful purchase in one click.</p>
            </div>
            <Link href="/history" className="text-xs font-semibold text-green hover:underline">
              Full history →
            </Link>
          </div>
          {lastTx.length === 0 ? (
            <div className="flex min-h-[140px] flex-col items-center justify-center rounded-2xl border border-dashed border-ink/18 bg-paper/65 text-center">
              <p className="text-sm font-medium text-ink/68">No delivered orders yet.</p>
              <Link
                href="/services?service=data"
                className="mt-2.5 inline-flex min-h-9 items-center rounded-xl bg-green/10 px-4 text-xs font-bold text-green hover:bg-green/15"
              >
                Buy your first data plan →
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
              {lastTx.map((transaction) => (
                <Link
                  key={transaction.id}
                  href={repeatHref(transaction)}
                  className="group rounded-2xl border border-line bg-[#faf9f5] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-green/35 hover:bg-white hover:shadow-[0_14px_30px_-24px_rgba(14,33,26,.45)]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-md bg-green/10 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold tracking-wider text-green">
                      {transaction.service}
                    </span>
                    <span className="font-mono-num text-[10px] font-semibold text-ink/45 transition group-hover:text-green">
                      Repeat ↗
                    </span>
                  </div>
                  <p className="font-mono-num mt-2.5 text-lg font-bold tabular-nums text-ink">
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

        <aside className="surface col-span-4 rounded-[24px] p-6">
          <div className="mb-3.5 flex items-start justify-between gap-3">
            <div>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
                Network health
              </p>
              <p className="mt-0.5 text-sm font-bold text-ink">
                {operational}/{networkRows.length} operational
              </p>
            </div>
            <span className="flex items-center gap-1.5 rounded-full bg-green/10 px-2.5 py-1 font-mono-num text-[10px] font-bold text-green">
              <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-green" />
              LIVE
            </span>
          </div>
          <ul className="space-y-2.5">
            {networkRows.map((network) => {
              const ok = network.status === "OPERATIONAL";
              const pct = Math.min(100, Math.max(0, Number(network.uptimePct) || 99));
              return (
                <li
                  key={network.code}
                  className="rounded-xl border border-line/85 bg-paper/65 px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor: ok ? NETWORK_COLORS[network.code] : "#e5484d",
                        }}
                      />
                      {network.name}
                    </span>
                    <span className="font-mono-num text-xs font-semibold tabular-nums text-ink/70">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/[0.08]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: ok ? "#168653" : "#e5484d",
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>

      <nav className="mt-5 grid grid-cols-4 gap-3" aria-label="Account shortcuts">
        {[
          {
            href: "/wallet",
            label: "Wallet & ledger",
            sub: "Fund & transfer",
            icon: "wallet" as const,
            badge: "bg-green/10 text-green",
          },
          {
            href: "/schedules",
            label: "Schedules",
            sub: "Auto top-ups",
            icon: "calendar" as const,
            badge: "bg-[#fcebd1] text-[#9a6316]",
          },
          {
            href: "/referrals",
            label: "Referrals",
            sub: "Invite & earn",
            icon: "referrals" as const,
            badge: "bg-[#efe9fa] text-[#6e4fb0]",
          },
          {
            href: "/agent",
            label: "Agent & API",
            sub: "Wholesale keys",
            icon: "data" as const,
            badge: "bg-[#e4eef7] text-[#2f6fae]",
          },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="surface surface-interactive group flex min-h-[72px] items-center gap-3 px-4 py-3"
          >
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                item.badge
              )}
            >
              <DashboardIcon name={item.icon} className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-ink group-hover:text-green">
                {item.label}
              </span>
              <span className="block truncate text-xs text-ink/55">{item.sub}</span>
            </span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
