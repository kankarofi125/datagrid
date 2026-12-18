"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay, NETWORK_COLORS } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { InstantTopUpCard } from "./InstantTopUpCard";
import {
  buildSparklineSvg,
  FALLBACK_NETWORKS,
  formatShortTxTime,
  isCreditService,
  repeatHref,
  txBadge,
  txDotColor,
  txSubtitle,
  txTitle,
  type DashboardProps,
} from "./types";

type ActivityTab = "all" | "purchases" | "deposits" | "transfers";

export function DashboardDesktop({
  phone,
  balance,
  recentTx,
  repeatTx,
  networks,
  quickPlans,
  beneficiaries,
  spend,
}: DashboardProps) {
  const { hidden } = useBalanceHidden();
  const [activityTab, setActivityTab] = useState<ActivityTab>("all");
  const [copiedId, setCopiedId] = useState(false);

  const networkRows = networks.length ? networks : FALLBACK_NETWORKS;
  const operational = networkRows.filter((n) => n.status === "OPERATIONAL").length;
  const formattedPhone = phone ? formatPhoneDisplay(phone) : "";
  const spark = buildSparklineSvg(spend.sparkline, 360, 56);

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
      .slice(0, 5);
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
    <div className="space-y-5 px-7 py-6 xl:px-9">
      {/* ── Top Row: Radiant Forest-Green Hero Wallet (7) + Live Instant Top-Up (5) ── */}
      <div className="grid grid-cols-12 items-stretch gap-5">
        <section className="wallet-card col-span-7 flex flex-col justify-between overflow-hidden rounded-[24px] p-6 text-white xl:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.15em] text-[#f2a63d]">
              Main Wallet · NGN
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {formattedPhone && (
                <button
                  type="button"
                  onClick={copyAccountId}
                  className="pressable font-mono-num inline-flex items-center gap-1.5 rounded-full border border-white/16 bg-white/10 px-3 py-1 text-[11px] text-white/90 transition hover:bg-white/16"
                >
                  <span>{copiedId ? "Copied ✓" : `ID · ${formattedPhone}`}</span>
                </button>
              )}
              {spend.commissionBalance > 0 ? (
                <Link
                  href="/referrals"
                  className="font-mono-num rounded-full border border-emerald-400/28 bg-emerald-400/16 px-3 py-1 text-[11px] font-semibold text-[#86efac] transition hover:bg-emerald-400/24"
                >
                  +{formatNaira(spend.commissionBalance, { compact: true })} rewards
                </Link>
              ) : (
                <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-emerald-400/28 bg-emerald-400/16 px-3 py-1 text-[11px] font-semibold text-[#86efac]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
                  {operational}/{networkRows.length} rails live
                </span>
              )}
            </div>
          </div>

          <div className="my-5">
            <BalanceAmount
              amount={balance}
              hidden={hidden}
              variant="hero"
              className="text-[46px] text-white xl:text-[52px]"
            />
            <p className="mt-2.5 flex items-center gap-2 text-xs text-white/62">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80] shadow-[0_0_0_4px_rgba(74,222,128,0.18)]" />
              <span>
                Available balance · Instant Payrant funding &amp; auto-refund protection
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/wallet?action=fund"
              className="pressable inline-flex h-[42px] items-center gap-1.5 rounded-[13px] bg-[#f9f8f3] px-5 text-[13px] font-bold text-[#052318] shadow-sm transition hover:bg-white"
            >
              <span aria-hidden>+</span>
              Add Money
            </Link>
            <Link
              href="/wallet?action=send"
              className="pressable inline-flex h-[42px] items-center gap-1.5 rounded-[13px] border border-white/18 bg-white/12 px-4 text-[13px] font-semibold text-white transition hover:bg-white/18"
            >
              <span aria-hidden>↗</span>
              Send Money
            </Link>
            <Link
              href="/wallet"
              className="pressable inline-flex h-[42px] items-center gap-1.5 rounded-[13px] border border-white/18 bg-white/12 px-4 text-[13px] font-semibold text-white transition hover:bg-white/18"
            >
              <span aria-hidden>⇄</span>
              Wallet &amp; Ledger
            </Link>
            <Link
              href="/services?service=identity"
              className="pressable inline-flex h-[42px] items-center gap-1.5 rounded-[13px] border border-emerald-400/28 bg-emerald-400/14 px-4 text-[13px] font-semibold text-[#bbf7d0] transition hover:bg-emerald-400/22"
            >
              <span aria-hidden>✦</span>
              NIN &amp; BVN Slip
            </Link>
          </div>
        </section>

        <div className="col-span-5">
          <InstantTopUpCard
            selfPhone={phone}
            quickPlans={quickPlans}
            beneficiaries={beneficiaries}
          />
        </div>
      </div>

      {/* ── Bottom Row: Recent Activity (7) + One-Tap Repeat & Monthly Spend (5) ── */}
      <div className="grid grid-cols-12 items-start gap-5">
        <section className="app-card col-span-7 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
              Recent Activity
            </h2>
            <div className="flex items-center gap-3">
              <div
                className="inline-flex rounded-[11px] border border-ink/[0.07] bg-[#f5f4ef] p-[3px]"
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
                    onClick={() => setActivityTab(key)}
                    className={cn(
                      "rounded-[8px] px-2.5 py-1 text-[11px] font-semibold transition",
                      activityTab === key
                        ? "bg-[#07291d] text-white"
                        : "text-ink/52 hover:text-ink"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Link
                href="/history"
                className="text-xs font-semibold text-green hover:underline"
              >
                View all →
              </Link>
            </div>
          </div>

          {filteredTx.length === 0 ? (
            <div className="mt-5 flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-ink/12 bg-[#f5f4ef]/60 px-6 text-center">
              <p className="text-sm font-semibold text-ink/75">
                {recentTx.length === 0
                  ? "No transactions yet"
                  : `No ${activityTab} transactions yet`}
              </p>
              <p className="mt-1 text-xs text-ink/50">
                Your instant receipts, deposits, and bill tokens appear here automatically.
              </p>
              <Link
                href="/services?service=data"
                className="pressable mt-4 inline-flex h-9 items-center rounded-xl bg-[#07291d] px-4 text-xs font-semibold text-white"
              >
                Buy your first bundle →
              </Link>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-ink/[0.07]">
              {filteredTx.map((tx) => {
                const badge = txBadge(tx);
                const credit = isCreditService(tx.service);
                const delivered = tx.status === "DELIVERED";
                const failed = tx.status === "FAILED" || tx.status === "CANCELLED";
                return (
                  <Link
                    key={tx.id}
                    href={`/history/${tx.orderRef}`}
                    className="grid grid-cols-[2.2fr_1.15fr_1fr_1fr] items-center gap-3 py-3 text-[13px] transition hover:bg-[#f5f4ef]/55"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full text-[10.5px] font-bold"
                        style={{ backgroundColor: badge.bg, color: badge.color }}
                      >
                        {badge.label}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">{txTitle(tx)}</p>
                        <p className="font-mono-num truncate text-[11px] text-ink/46">
                          {txSubtitle(tx)}
                        </p>
                      </div>
                    </div>

                    <span className="font-mono-num truncate text-[11.5px] text-ink/50">
                      {formatShortTxTime(tx.createdAt)}
                    </span>

                    <div>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          delivered
                            ? "bg-green/[0.09] text-green"
                            : failed
                              ? "bg-danger/[0.09] text-danger"
                              : "bg-amber/15 text-amber-ink"
                        )}
                      >
                        <span className="text-[8px]" aria-hidden>●</span>
                        {delivered
                          ? credit
                            ? "Settled"
                            : "Delivered"
                          : tx.status.charAt(0) + tx.status.slice(1).toLowerCase()}
                      </span>
                    </div>

                    <span
                      className={cn(
                        "font-num text-right text-[13.5px] font-semibold tracking-[-0.02em]",
                        credit ? "text-green" : "text-ink"
                      )}
                    >
                      {credit ? "+" : "-"}
                      {formatNaira(tx.amount)}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <div className="col-span-5 flex flex-col gap-5">
          {/* One-Tap Repeat Card */}
          <section className="app-card p-5 xl:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
                One-Tap Repeat
              </h2>
              <span className="font-mono-num text-[10.5px] text-ink/45">
                Saved &amp; recent
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {repeatTx.length > 0 ? (
                repeatTx.slice(0, 2).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 rounded-[14px] border border-ink/[0.06] bg-[#f7f6f1] px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: txDotColor(tx) }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-ink">
                          {txTitle(tx)} · {formatNaira(tx.amount, { compact: true })}
                        </p>
                        <p className="font-mono-num truncate text-[10.5px] text-ink/48">
                          {txSubtitle(tx)}
                        </p>
                      </div>
                    </div>
                    <Link
                      href={repeatHref(tx)}
                      className="pressable shrink-0 rounded-full bg-[#07291d] px-3 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-[#104833]"
                    >
                      Repeat
                    </Link>
                  </div>
                ))
              ) : (
                <div className="rounded-[14px] border border-dashed border-ink/12 bg-[#f7f6f1]/70 px-4 py-4 text-center">
                  <p className="text-xs font-medium text-ink/60">
                    Your recent data &amp; bill purchases will appear here for 1-click reorders.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Monthly Spend Breakdown & Sparkline Card */}
          <Link
            href="/analytics"
            className="app-card pressable flex flex-col justify-between gap-3 p-5 transition hover:border-green/30 xl:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.1em] text-ink/45">
                  Monthly Spend
                </p>
                <p className="font-num mt-1 text-[28px] font-bold leading-none tracking-[-0.04em] text-ink">
                  {formatNaira(spend.monthlyTotal, { compact: true })}
                </p>
              </div>
              <span className="font-num inline-flex items-center rounded-full bg-green/[0.09] px-2.5 py-1 text-[11px] font-semibold text-green">
                {spend.commissionBalance > 0
                  ? `Earned ${formatNaira(spend.commissionBalance, { compact: true })}`
                  : "Analytics →"}
              </span>
            </div>

            <div>
              <div className="flex h-[5px] gap-[2px] overflow-hidden rounded-full bg-[#e8ebe9]">
                {spend.monthlyTotal > 0 ? (
                  <>
                    {spend.dataPct > 0 && (
                      <div
                        className="rounded-full bg-green"
                        style={{ width: `${spend.dataPct}%` }}
                      />
                    )}
                    {spend.powerPct > 0 && (
                      <div
                        className="rounded-full bg-[#0d3e2b]"
                        style={{ width: `${spend.powerPct}%` }}
                      />
                    )}
                    {spend.otherPct > 0 && (
                      <div
                        className="rounded-full bg-[#c9d3ce]"
                        style={{ width: `${spend.otherPct}%` }}
                      />
                    )}
                  </>
                ) : (
                  <div className="w-full rounded-full bg-ink/[0.08]" />
                )}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink/52">
                <span>
                  Data <strong className="text-ink">{spend.dataPct}%</strong>
                </span>
                <span>
                  Power <strong className="text-ink">{spend.powerPct}%</strong>
                </span>
                <span>
                  Other <strong className="text-ink">{spend.otherPct}%</strong>
                </span>
              </div>
            </div>

            <svg viewBox="0 0 360 56" className="h-[56px] w-full" aria-hidden>
              <defs>
                <linearGradient id="deskSpendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#168653" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#168653" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <path d={spark.area} fill="url(#deskSpendGrad)" />
              <path
                d={spark.line}
                fill="none"
                stroke="#168653"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle
                cx={spark.lastX}
                cy={spark.lastY}
                r="4"
                fill="#168653"
                stroke="#ffffff"
                strokeWidth="2"
              />
            </svg>

            {/* Subtle Network Rail Health Footer */}
            <div className="flex items-center justify-between border-t border-ink/[0.06] pt-2.5 text-[11px] text-ink/52">
              <span className="font-mono-num text-[10px] uppercase tracking-wider">
                Live rails
              </span>
              <div className="flex items-center gap-3">
                {networkRows.map((net) => (
                  <span key={net.code} className="inline-flex items-center gap-1 font-medium text-ink/70">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor:
                          net.status === "OPERATIONAL"
                            ? NETWORK_COLORS[net.code]
                            : "#e5484d",
                      }}
                    />
                    {net.name}
                  </span>
                ))}
              </div>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
