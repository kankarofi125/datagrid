"use client";

import Link from "next/link";
import { formatNaira } from "@/lib/money";
import { MenuButton } from "@/components/layout/AppTopBar";
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import { step } from "@/components/layout/motion";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { SERVICES } from "@/components/layout/places";
import { Glyph } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { BalanceTile } from "./BalanceTile";
import { ActivityEmpty, ActivityRow, CardTitle, ServiceTile, SpendCard, TxTile } from "./shared";
import { maskShortNumber, repeatHref, txTitle, type DashboardProps } from "./types";

export function DashboardMobile({
  name,
  phone,
  balance,
  recentTx,
  repeatTx,
  networks,
  spend,
}: DashboardProps) {
  return (
    <div className="px-3 pb-3">
      <header
        className="flex items-center gap-3 pb-3"
        style={{ paddingTop: "max(12px, env(safe-area-inset-top, 12px))" }}
      >
        <MenuButton name={name} phone={phone} />
        <h1 className="display min-w-0 flex-1 truncate text-[19px] leading-6! text-ink">
          Hi, {name.trim().split(/\s+/)[0]}
        </h1>
        <button
          type="button"
          onClick={openCustomerCommandPalette}
          aria-label="Search"
          className="pressable grid h-11 w-11 place-items-center rounded-control bg-card text-ink"
        >
          <Icon name="search" />
        </button>
        <NotificationBell tone="floating" />
      </header>

      <div className="space-y-gutter">
        {/* The mark at work: a big forest tile, one lit square beside a plain one. */}
        <div className="bento rise-group grid-cols-2">
          <BalanceTile balance={balance} phone={phone} commission={spend.commissionBalance} className="col-span-2 min-h-48" />
          <Link href="/wallet?action=fund" className="amber-card pressable flex h-24 flex-col justify-between p-4">
            <Icon name="plus" size={24} strokeWidth={2.4} />
            <span className="text-[15px] font-bold">Add money</span>
          </Link>
          <Link href="/wallet?action=send" className="surface pressable flex h-24 flex-col justify-between p-4 text-ink">
            <Icon name="send" size={24} strokeWidth={2} />
            <span className="text-[15px] font-bold">Send money</span>
          </Link>
        </div>

        <nav aria-label="Services" className="bento rise grid-cols-3 md:grid-cols-6" style={step(3)} data-reveal>
          {SERVICES.map((service) => (
            <ServiceTile key={service.href} service={service} className="aspect-[1.12] md:aspect-square" />
          ))}
        </nav>

        {repeatTx.length > 0 && (
          <section aria-labelledby="buy-again" className="rise" style={step(4)} data-reveal>
            <h2 id="buy-again" className="px-1 pb-2 pt-3 text-[17px] font-bold tracking-[-0.02em] text-ink">
              Buy again
            </h2>
            <div className="no-scrollbar -mx-3 flex snap-x scroll-px-3 gap-gutter overflow-x-auto px-3">
              {repeatTx.map((tx) => (
                <Link
                  key={tx.id}
                  href={repeatHref(tx)}
                  className="surface pressable flex w-44 shrink-0 snap-start flex-col justify-between gap-5 p-4"
                >
                  <span className="flex items-start justify-between gap-2">
                    <TxTile tx={tx} />
                    <span className="num text-sm font-bold text-ink">{formatNaira(tx.amount, { compact: true })}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-[13px] font-semibold leading-[1.15rem] text-ink">{txTitle(tx)}</span>
                    <span className="num mt-0.5 block truncate text-xs text-ink/65">
                      {maskShortNumber(tx.phone || tx.meterNumber)}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="surface overflow-hidden">
          <div className="rise py-3 pl-5 pr-4" style={step(5)} data-reveal>
            <CardTitle href="/history" linkLabel="See all activity">
              Recent activity
            </CardTitle>
          </div>
          {recentTx.length === 0 ? (
            <div className="rise -mt-3" style={step(6)} data-reveal>
              <ActivityEmpty
                title="No transactions yet"
                body="Add money or buy data and your receipts will show here."
              />
            </div>
          ) : (
            <ul className="pb-1">
              {recentTx.slice(0, 4).map((tx, index) => (
                <li key={tx.id} className="rise" style={step(5 + index)} data-reveal>
                  <ActivityRow tx={tx} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <SpendCard spend={spend} networks={networks} order={5} />

        <Link
          href="/schedules"
          className="moss-panel rise pressable flex items-center gap-4 p-5 text-ink"
          style={step(6)}
          data-reveal
        >
          <Glyph name="autopay" size={32} cut="var(--sage)" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold">Never run out</span>
            <span className="block text-[13px] text-ink/70">Let Auto-pay renew your data for you</span>
          </span>
          <Icon name="arrow-up-right" strokeWidth={2.1} />
        </Link>
      </div>
    </div>
  );
}
