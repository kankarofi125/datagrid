"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatNaira } from "@/lib/money";
import { step } from "@/components/layout/motion";
import { SERVICES } from "@/components/layout/places";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { BalanceTile } from "./BalanceTile";
import { InstantTopUpCard } from "./InstantTopUpCard";
import { ActivityEmpty, ActivityRow, CardTitle, ServiceTile, SpendCard, TxTile } from "./shared";
import { repeatHref, txSubtitle, txTitle, type DashboardProps } from "./types";

type ActivityTab = "all" | "purchases" | "deposits" | "transfers";

export function DashboardDesktop({
  phone,
  balance,
  recentTx,
  repeatTx,
  networks,
  services,
  quickPlans,
  beneficiaries,
  spend,
}: DashboardProps) {
  const [activityTab, setActivityTab] = useState<ActivityTab>("all");
  // The list waits its turn on opening only; a change of tab starts at once.
  const [switched, setSwitched] = useState(false);
  const listStart = switched ? 0 : 2;

  const filteredTx = useMemo(() => {
    return recentTx
      .filter((tx) => {
        if (activityTab === "all") return true;
        if (activityTab === "deposits") {
          return tx.service === "WALLET_FUND" || tx.service === "COMMISSION_PAYOUT";
        }
        if (activityTab === "transfers") {
          return tx.service === "WALLET_TRANSFER";
        }
        return (
          tx.service !== "WALLET_FUND" &&
          tx.service !== "WALLET_TRANSFER" &&
          tx.service !== "COMMISSION_PAYOUT"
        );
      })
      .slice(0, 8);
  }, [recentTx, activityTab]);

  return (
    <div className="bento grid-cols-1 items-start px-gutter xl:grid-cols-12">
      <div className="bento min-w-0 xl:col-span-8">
        {/* The mark at work: one big forest tile, one lit square, two plain ones. */}
        <div className="bento rise-group grid-cols-8 grid-rows-2">
          <BalanceTile
            balance={balance}
            phone={phone}
            commission={spend.commissionBalance}
            className="col-span-5 row-span-2 min-h-[17rem]"
          />
          <Link
            href="/wallet?action=fund"
            className="amber-card group col-span-3 flex flex-col justify-between p-5 transition-colors hover:bg-brand-hover"
          >
            <span className="flex items-start justify-between">
              <Icon name="plus" size={30} strokeWidth={2.4} />
              <Icon
                name="arrow-up-right"
                size={22}
                strokeWidth={2.2}
                className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </span>
            <span className="display text-[22px]">Add money</span>
          </Link>
          <div className="bento col-span-3 grid-cols-2">
            <Link href="/wallet?action=send" className="surface surface-interactive flex flex-col justify-between p-4 text-ink">
              <Icon name="send" size={24} strokeWidth={2} />
              <span className="text-[15px] font-bold leading-tight">Send money</span>
            </Link>
            <Link href="/wallet" className="surface surface-interactive flex flex-col justify-between p-4 text-ink">
              <Icon name="bank" size={24} strokeWidth={2} />
              <span className="text-[15px] font-bold leading-tight">Bank details</span>
            </Link>
          </div>
        </div>

        <nav aria-label="Services" className="bento rise grid-cols-6" style={step(1)}>
          {SERVICES.map((service) => (
            <ServiceTile key={service.href} service={service} className="h-28" />
          ))}
        </nav>

        <section className="surface overflow-hidden">
          <div className="rise px-5 pt-4" style={step(2)} data-reveal>
            <CardTitle href="/history" linkLabel="See all activity">
              Recent activity
            </CardTitle>
            <div className="segmented mb-2 mt-3" role="tablist" aria-label="Filter recent activity">
              {(
                [
                  ["all", "All"],
                  ["purchases", "Purchases"],
                  ["deposits", "Deposits"],
                  ["transfers", "Transfers"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activityTab === key}
                  onClick={() => {
                    setActivityTab(key);
                    if (key !== activityTab) setSwitched(true);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredTx.length === 0 ? (
            <div key={activityTab} className="rise" style={step(listStart)} data-reveal>
              <ActivityEmpty
                title={recentTx.length === 0 ? "No transactions yet" : `No ${activityTab} to show`}
                body="Purchases, deposits and transfers appear here with their receipts."
              />
            </div>
          ) : (
            // Keyed by tab, so the other list arrives instead of blinking in.
            <ul key={activityTab} className="pb-1">
              {filteredTx.map((tx, index) => (
                <li key={tx.id} className="rise" style={step(listStart + index)} data-reveal>
                  <ActivityRow tx={tx} wide />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid min-w-0 grid-cols-2 items-start gap-gutter xl:col-span-4 xl:flex xl:flex-col xl:items-stretch">
        <InstantTopUpCard
          order={1}
          selfPhone={phone}
          services={services}
          quickPlans={quickPlans}
          beneficiaries={beneficiaries}
        />
        <SpendCard spend={spend} networks={networks} order={2} />

        {repeatTx.length > 0 && (
          <section className="surface col-span-2 overflow-hidden">
            <div className="rise px-5 pb-1 pt-4" style={step(3)} data-reveal>
              <CardTitle>Buy again</CardTitle>
            </div>
            <ul className="pb-1">
              {repeatTx.slice(0, 3).map((tx, index) => (
                <li key={tx.id} className="rise" style={step(3 + index)} data-reveal>
                  <div className="list-row px-5">
                    <TxTile tx={tx} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{txTitle(tx)}</p>
                      <p className="num truncate text-xs text-ink/65">
                        {formatNaira(tx.amount, { compact: true })} · {txSubtitle(tx)}
                      </p>
                    </div>
                    <ButtonLink href={repeatHref(tx)} variant="soft" size="sm">
                      Repeat
                    </ButtonLink>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
