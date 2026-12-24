"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { BalanceEyeButton } from "@/components/ui/BalanceEyeToggle";
import { ButtonLink } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { InstantTopUpCard } from "./InstantTopUpCard";
import { ActivityEmpty, ActivityRow, CardTitle, SpendCard, TxTile } from "./shared";
import {
  repeatHref,
  txSubtitle,
  txTitle,
  type DashboardProps,
} from "./types";
import { step } from "@/components/layout/motion";

type ActivityTab = "all" | "purchases" | "deposits" | "transfers";

const SERVICES: { href: string; label: string; icon: IconName }[] = [
  { href: "/services?service=data", label: "Data", icon: "data" },
  { href: "/services?service=airtime", label: "Airtime", icon: "phone" },
  { href: "/services?service=electricity", label: "Electricity", icon: "bolt" },
  { href: "/services?service=cable", label: "Cable TV", icon: "tv" },
  { href: "/services?service=pins", label: "Exam pins", icon: "cap" },
  { href: "/services?service=identity", label: "NIN & BVN", icon: "id-card" },
];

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
  const { hidden } = useBalanceHidden();
  const [activityTab, setActivityTab] = useState<ActivityTab>("all");
  const [copiedId, setCopiedId] = useState(false);
  // The list waits its turn on opening only; a change of tab starts at once.
  const [switched, setSwitched] = useState(false);
  const listStart = switched ? 0 : 2;

  const formattedPhone = phone ? formatPhoneDisplay(phone) : "";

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

  async function copyAccountId() {
    if (!phone) return;
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1600);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="mx-auto grid max-w-[1320px] grid-cols-1 items-start gap-5 px-7 py-6 xl:grid-cols-12 xl:px-9">
      <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
        {/* Balance */}
        <section className="bezel rise" aria-label="Wallet balance">
          <div className="bezel-inner navy-card p-6 xl:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13px] font-medium text-steel-light">Wallet balance</h2>
                <BalanceEyeButton className="h-8 w-8 rounded-full text-steel-light opacity-100 hover:bg-white/10 hover:text-white" />
              </div>
              {formattedPhone && (
                <button
                  type="button"
                  onClick={copyAccountId}
                  aria-label="Copy wallet ID"
                  className="pressable inline-flex h-9 items-center gap-2 rounded-full border border-white/15 bg-white/8 pl-3.5 pr-3 text-xs text-white hover:bg-white/15"
                >
                  <span className="text-steel-light">{copiedId ? "Copied" : "Wallet ID"}</span>
                  <span className="num font-semibold">{formattedPhone}</span>
                  <Icon
                    name={copiedId ? "check" : "copy"}
                    size={14}
                    className={copiedId ? "pop text-success-bright [--i:0]" : "text-steel-light"}
                  />
                </button>
              )}
            </div>

            <div className="mt-3">
              <BalanceAmount amount={balance} hidden={hidden} variant="hero" className="text-white" />
            </div>

            {spend.commissionBalance > 0 && (
              <Link
                href="/referrals"
                className="mt-2 inline-flex min-h-8 items-center gap-1.5 text-[13px] font-medium text-success-bright hover:underline"
              >
                <Icon name="gift" size={16} />
                <span>
                  <span className="num font-semibold">
                    {formatNaira(spend.commissionBalance, { compact: true })}
                  </span>{" "}
                  in referral rewards
                </span>
                <Icon name="chevron-right" size={14} />
              </Link>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <ButtonLink href="/wallet?action=fund" variant="inverse">
                <Icon name="plus" size={18} />
                Add money
              </ButtonLink>
              <ButtonLink href="/wallet?action=send" variant="inverse-ghost">
                <Icon name="send" size={18} />
                Send money
              </ButtonLink>
              <ButtonLink href="/wallet" variant="inverse-ghost">
                <Icon name="wallet" size={18} />
                Open wallet
              </ButtonLink>
            </div>
          </div>
        </section>

        {/* Services */}
        <nav
          aria-label="Services"
          className="rise grid grid-cols-6 gap-3 xl:gap-4"
          style={step(1)}
        >
          {SERVICES.map((service) => (
            <Link
              key={service.href}
              href={service.href}
              className="surface surface-interactive group flex flex-col items-center gap-2.5 px-2 py-4 text-center"
            >
              <span className="icon-tile group-hover:bg-brand-soft group-hover:text-brand">
                <Icon name={service.icon} />
              </span>
              <span className="text-[13px] font-semibold text-ink">{service.label}</span>
            </Link>
          ))}
        </nav>

        {/* Activity */}
        <section className="surface overflow-hidden">
          <div className="rise px-6 pt-5" style={step(2)} data-reveal>
            <CardTitle href="/history" linkLabel="View all">
              Recent activity
            </CardTitle>
            <div
              className="segmented mb-3 mt-3"
              role="tablist"
              aria-label="Filter recent activity"
            >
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
            <div key={activityTab} className="rise border-t border-line" style={step(listStart)} data-reveal>
              <ActivityEmpty
                title={
                  recentTx.length === 0
                    ? "No transactions yet"
                    : `No ${activityTab} to show`
                }
                body="Purchases, deposits and transfers appear here with their receipts."
              />
            </div>
          ) : (
            // Keyed by tab, so the other list arrives instead of blinking in.
            <ul key={activityTab} className="border-t border-line">
              {filteredTx.map((tx, index) => (
                <li key={tx.id} className="rise" style={step(listStart + index)} data-reveal>
                  <ActivityRow tx={tx} wide />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid min-w-0 grid-cols-2 items-start gap-5 xl:col-span-4 xl:flex xl:flex-col xl:items-stretch">
        <InstantTopUpCard
          order={1}
          selfPhone={phone}
          services={services}
          quickPlans={quickPlans}
          beneficiaries={beneficiaries}
        />

        <Link
          href="/wallet?action=fund"
          className="surface surface-interactive rise order-last col-span-2 flex items-center gap-3 p-4 lg:px-5 xl:order-none"
          style={step(2)}
          data-reveal
        >
          <span className="icon-tile">
            <Icon name="bank" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">Fund by bank transfer</span>
            <span className="block text-xs text-ink/65">See your account details</span>
          </span>
          <Icon name="chevron-right" size={18} className="text-ink/45" />
        </Link>

        <SpendCard spend={spend} networks={networks} order={3} />

        <section className="surface col-span-2 overflow-hidden">
          <div className="rise px-5 pb-3 pt-5 lg:px-6" style={step(4)} data-reveal>
            <CardTitle>Buy again</CardTitle>
          </div>
          {repeatTx.length > 0 ? (
            <ul className="border-t border-line">
              {repeatTx.slice(0, 3).map((tx, index) => (
                <li key={tx.id} className="rise" style={step(4 + index)} data-reveal>
                  <div className="list-row px-5 lg:px-6">
                    <TxTile tx={tx} />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium text-ink">{txTitle(tx)}</p>
                      <p className="num truncate text-xs text-ink/60">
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
          ) : (
            <p
              className="rise border-t border-line px-5 py-5 text-[13px] leading-relaxed text-ink/65 lg:px-6"
              style={step(5)}
              data-reveal
            >
              Your delivered data, airtime and bill purchases appear here so you can buy them
              again in one tap.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
