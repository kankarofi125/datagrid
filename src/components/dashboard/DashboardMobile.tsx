"use client";

import Link from "next/link";
import { useState } from "react";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { BalanceEyeButton } from "@/components/ui/BalanceEyeToggle";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import { ActivityEmpty, ActivityRow, CardTitle, SpendCard, TxTile } from "./shared";
import {
  maskShortNumber,
  repeatHref,
  txTitle,
  type DashboardProps,
} from "./types";
import { step } from "@/components/layout/motion";

const ACTIONS: { href: string; label: string; icon: IconName }[] = [
  { href: "/wallet?action=fund", label: "Add money", icon: "plus" },
  { href: "/wallet?action=send", label: "Send", icon: "send" },
  { href: "/services?service=data", label: "Buy data", icon: "data" },
  { href: "/services?service=electricity", label: "Pay bills", icon: "bolt" },
];

const SERVICES: { href: string; label: string; icon: IconName }[] = [
  { href: "/services?service=data", label: "Data", icon: "data" },
  { href: "/services?service=airtime", label: "Airtime", icon: "phone" },
  { href: "/services?service=electricity", label: "Electricity", icon: "bolt" },
  { href: "/services?service=cable", label: "Cable TV", icon: "tv" },
  { href: "/services?service=pins", label: "Exam pins", icon: "cap" },
  { href: "/services?service=identity", label: "NIN & BVN", icon: "id-card" },
  { href: "/schedules", label: "Auto-pay", icon: "repeat" },
  { href: "/referrals", label: "Refer", icon: "gift" },
];

const FALLBACK_REPEATS: { href: string; title: string; sub: string; icon: IconName }[] = [
  { href: "/services?service=data", title: "Buy data", sub: "All networks", icon: "data" },
  { href: "/services?service=airtime", title: "Buy airtime", sub: "All networks", icon: "phone" },
];

const UTILITY_BUTTON =
  "pressable grid h-11 w-11 place-items-center rounded-full border border-line bg-card text-ink shadow-soft";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length || /^\d/.test(parts[0]!)) return null;
  return (parts[0]![0]! + (parts.length > 1 ? parts[parts.length - 1]![0]! : "")).toUpperCase();
}

export function DashboardMobile({
  name,
  phone,
  balance,
  recentTx,
  repeatTx,
  networks,
  spend,
}: DashboardProps) {
  const { hidden } = useBalanceHidden();
  const [copiedId, setCopiedId] = useState(false);

  const formattedPhone = phone ? formatPhoneDisplay(phone) : "";
  const letters = initials(name);

  async function copyAccountId() {
    if (!phone) return;
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1600);
    } catch {
      /* clipboard may be blocked in webviews */
    }
  }

  return (
    <div className="min-h-screen bg-canvas">
      <header
        className="flex items-center gap-3 px-4 pb-4 sm:px-5"
        style={{ paddingTop: "max(14px, env(safe-area-inset-top, 14px))" }}
      >
        <span
          aria-hidden
          className="pop grid h-11 w-11 shrink-0 place-items-center rounded-full bg-navy text-sm font-semibold text-white"
        >
          {letters ?? <Icon name="user" />}
        </span>
        <div className="rise min-w-0 flex-1">
          <p className="text-xs text-ink/65">Welcome back</p>
          <h1 className="truncate text-base font-semibold tracking-[-0.015em] text-ink">{name}</h1>
        </div>
        <button
          type="button"
          onClick={openCustomerCommandPalette}
          aria-label="Quick search"
          className={UTILITY_BUTTON}
        >
          <Icon name="search" />
        </button>
        <NotificationBell className="[&>button]:h-11 [&>button]:w-11 [&>button]:rounded-full" />
      </header>

      <div className="space-y-4 px-4 pb-6 sm:px-5">
        {/* Balance */}
        <section className="bezel rise" style={step(1)} aria-label="Wallet balance">
          <div className="bezel-inner navy-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-medium text-steel-light">Wallet balance</h2>
              <BalanceEyeButton className="-mr-2.5 -mt-2 h-11 w-11 rounded-full text-steel-light opacity-100" />
            </div>
            <BalanceAmount amount={balance} hidden={hidden} variant="hero" className="text-white" />

            <div className="mt-2 flex flex-wrap items-center gap-x-4">
              {formattedPhone && (
                <button
                  type="button"
                  onClick={copyAccountId}
                  className="pressable inline-flex min-h-11 items-center gap-1.5 text-xs text-steel-light"
                  aria-label="Copy wallet ID"
                >
                  <span>{copiedId ? "Copied" : "Wallet ID"}</span>
                  <span className="num font-semibold text-white">{formattedPhone}</span>
                  <Icon
                    name={copiedId ? "check" : "copy"}
                    size={14}
                    className={cn(copiedId && "pop text-success-bright [--i:0]")}
                  />
                </button>
              )}
              {spend.commissionBalance > 0 && (
                <Link
                  href="/referrals"
                  className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-success-bright"
                >
                  <Icon name="gift" size={14} />
                  <span>
                    <span className="num font-semibold">
                      {formatNaira(spend.commissionBalance, { compact: true })}
                    </span>{" "}
                    rewards
                  </span>
                </Link>
              )}
            </div>

            <div className="mt-2 grid grid-cols-4 gap-2 border-t border-white/12 pt-4">
              {ACTIONS.map((action, index) => (
                <Link
                  key={action.href}
                  href={action.href}
                  className="pressable flex flex-col items-center gap-2"
                >
                  <span
                    // Starts once the card is mostly in.
                    style={step(2 + index * 0.8)}
                    className={cn(
                      "pop grid h-12 w-12 place-items-center rounded-2xl",
                      index === 0 ? "bg-paper text-paper-ink" : "bg-white/10 text-white"
                    )}
                  >
                    <Icon name={action.icon} />
                  </span>
                  <span className="whitespace-nowrap text-xs font-medium text-white">
                    {action.label}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Services */}
        <nav
          aria-label="Services"
          className="surface rise grid grid-cols-4 gap-y-3 px-2 py-4"
          style={step(3)}
          data-reveal
        >
          {SERVICES.map((service) => (
            <Link
              key={service.href}
              href={service.href}
              className="pressable flex flex-col items-center gap-2 text-center"
            >
              <span className="icon-tile h-12 w-12">
                <Icon name={service.icon} />
              </span>
              <span className="text-xs font-medium text-ink">{service.label}</span>
            </Link>
          ))}
        </nav>

        {/* Buy again */}
        <section aria-labelledby="mobile-repeat" className="rise" style={step(4)} data-reveal>
          <h2 id="mobile-repeat" className="mb-2.5 text-[15px] font-semibold text-ink">
            Buy again
          </h2>
          <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:-mx-5 sm:scroll-px-5 sm:px-5">
            {repeatTx.length > 0
              ? repeatTx.map((tx) => (
                  <Link
                    key={tx.id}
                    href={repeatHref(tx)}
                    className="surface pressable flex w-48 shrink-0 snap-start flex-col gap-2.5 p-3.5"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <TxTile tx={tx} />
                      <Icon name="repeat" size={18} className="text-ink/60" />
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 min-h-10 text-[13px] font-semibold leading-5 text-ink">
                        {txTitle(tx)}
                      </span>
                      <span className="num block truncate text-xs text-ink/60">
                        {maskShortNumber(tx.phone || tx.meterNumber)}
                      </span>
                    </span>
                    <span className="num text-sm font-bold text-ink">
                      {formatNaira(tx.amount, { compact: true })}
                    </span>
                  </Link>
                ))
              : FALLBACK_REPEATS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="surface pressable flex w-48 shrink-0 snap-start items-center gap-3 p-3.5"
                  >
                    <span className="icon-tile">
                      <Icon name={item.icon} />
                    </span>
                    <span>
                      <span className="block text-[13px] font-semibold text-ink">{item.title}</span>
                      <span className="block text-xs text-ink/60">{item.sub}</span>
                    </span>
                  </Link>
                ))}
          </div>
        </section>

        <SpendCard spend={spend} networks={networks} order={5} />

        {/* Activity */}
        <section className="surface overflow-hidden">
          <div className="rise px-4 py-3.5" style={step(5)} data-reveal>
            <CardTitle href="/history" linkLabel="See all">
              Recent activity
            </CardTitle>
          </div>
          {recentTx.length === 0 ? (
            <div className="rise border-t border-line" style={step(6)} data-reveal>
              <ActivityEmpty
                title="No transactions yet"
                body="Add money or buy data and your receipts will show here."
              />
            </div>
          ) : (
            <ul className="border-t border-line">
              {recentTx.slice(0, 4).map((tx, index) => (
                <li key={tx.id} className="rise" style={step(5 + index)} data-reveal>
                  <ActivityRow tx={tx} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <Link href="/agent" className="surface list-row rise" style={step(6)} data-reveal>
          <span className="icon-tile">
            <Icon name="code" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-ink">Agent &amp; API</span>
            <span className="block text-xs text-ink/60">Reseller tools</span>
          </span>
          <span className="rounded-full bg-warning-soft px-2.5 py-1 text-[11px] font-medium text-warning">
            Soon
          </span>
          <Icon name="chevron-right" size={18} className="text-ink/45" />
        </Link>
      </div>
    </div>
  );
}
