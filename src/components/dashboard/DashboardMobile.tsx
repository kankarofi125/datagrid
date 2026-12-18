"use client";

import Link from "next/link";
import { useState } from "react";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay, NETWORK_COLORS } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { BalanceEyeButton } from "@/components/ui/BalanceEyeToggle";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { useMobileScrollChrome } from "@/hooks/useMobileScrollChrome";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import {
  buildSparklineSvg,
  FALLBACK_NETWORKS,
  formatShortTxTime,
  isCreditService,
  maskShortNumber,
  repeatHref,
  txBadge,
  txDotColor,
  txSubtitle,
  txTitle,
  type DashboardProps,
} from "./types";

export function DashboardMobile({
  phone,
  balance,
  recentTx,
  repeatTx,
  networks,
  spend,
}: DashboardProps) {
  const { hidden } = useBalanceHidden();
  const [copiedId, setCopiedId] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  const { scrollY, condensed, tucked } = useMobileScrollChrome({
    floatThreshold: 14,
    tuckThreshold: 440,
    forceVisible: bellOpen,
  });

  // Switch floating header pills from dark hero glass → frosted alabaster glass once past the hero.
  const overLightSheet = scrollY >= 210;

  const networkRows = networks.length ? networks : FALLBACK_NETWORKS;
  const operational = networkRows.filter((n) => n.status === "OPERATIONAL").length;
  const spark = buildSparklineSvg(spend.sparkline, 120, 34);
  const formattedPhone = phone ? formatPhoneDisplay(phone) : "";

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
    <div className="min-h-screen bg-[#f5f4ef]">
      {/* ── Isolated Floating Mobile Header Pills (adaptive hero glass → light glass on scroll) ── */}
      <header
        className="pointer-events-none fixed inset-x-0 top-0 z-30 lg:hidden"
        style={{ paddingTop: "max(10px, env(safe-area-inset-top, 10px))" }}
      >
        <div
          className={cn(
            "mx-auto flex h-[44px] max-w-lg items-center justify-between gap-2 px-4 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] sm:px-5",
            "motion-reduce:transition-none",
            "focus-within:translate-y-0 focus-within:opacity-100",
            tucked && "-translate-y-[calc(100%+24px)] opacity-0"
          )}
        >
          {/* Isolated Brand Pill */}
          <Link
            href="/dashboard"
            aria-label="DataGrid home"
            className={cn(
              "pressable pointer-events-auto inline-flex h-10 min-w-0 items-center rounded-full transition-[padding,background-color,box-shadow,color] duration-250 ease-out",
              overLightSheet
                ? "floating-glass-pill-elevated text-ink"
                : "floating-glass-pill-hero text-white",
              condensed ? "w-10 justify-center p-1.5" : "gap-2 pl-1.5 pr-3.5"
            )}
          >
            <span
              className={cn(
                "grid h-7 w-7 shrink-0 place-items-center rounded-full p-0.5 transition-colors",
                overLightSheet
                  ? "bg-white shadow-[0_1px_4px_-1px_rgba(6,28,20,0.16)]"
                  : "bg-white/[0.12]"
              )}
            >
              <BrandLogo
                variant="mark"
                tone={overLightSheet ? "default" : "inverse"}
                priority
                alt=""
                className="w-full"
              />
            </span>
            {!condensed && (
              <span className="truncate text-[14.5px] font-bold tracking-[-0.025em]">
                DataGrid
              </span>
            )}
          </Link>

          {/* Isolated Utility Orbs: Search | Eye | Bell */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={openCustomerCommandPalette}
              aria-label="Quick search"
              className={cn(
                "pressable pointer-events-auto grid h-10 w-10 place-items-center rounded-full transition active:scale-95",
                overLightSheet
                  ? "floating-glass-pill-elevated text-ink/80 hover:text-green"
                  : "floating-glass-pill-hero text-white hover:bg-white/20"
              )}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
            </button>

            <BalanceEyeButton
              className={cn(
                "pointer-events-auto h-10 w-10 rounded-full opacity-100 transition active:scale-95",
                overLightSheet
                  ? "floating-glass-pill-elevated text-ink/80 hover:text-green"
                  : "floating-glass-pill-hero text-white hover:bg-white/20 hover:text-white"
              )}
            />

            <div className="pointer-events-auto">
              <NotificationBell
                tone={overLightSheet ? "floating" : "glass"}
                onOpenChange={setBellOpen}
              />
            </div>
          </div>
        </div>
      </header>

      {/* ── Option A: Full-Bleed Radiant Forest-Green Hero ── */}
      <section
        className="app-hero-radiant relative px-4 pb-9 text-white sm:px-5"
        style={{
          paddingTop: "calc(max(10px, env(safe-area-inset-top, 10px)) + 52px)",
        }}
      >
        {/* Centered Compact Wallet Balance */}
        <div className="mt-2 text-center">
          {formattedPhone ? (
            <button
              type="button"
              onClick={copyAccountId}
              className="pressable font-mono-num mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-white/[0.09] px-2.5 py-1 text-[11px] text-white/85 backdrop-blur-sm transition hover:bg-white/[0.14]"
              aria-label="Copy DataGrid wallet phone number"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
              <span>
                {copiedId ? "Copied wallet ID ✓" : `Wallet ID · ${formattedPhone}`}
              </span>
              {!copiedId && (
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden
                >
                  <rect x="9" y="9" width="12" height="12" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              )}
            </button>
          ) : (
            <span className="font-mono-num mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-white/[0.09] px-2.5 py-1 text-[11px] text-white/85">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
              Main Wallet · {operational}/{networkRows.length} Live
            </span>
          )}

          <div>
            <BalanceAmount
              amount={balance}
              hidden={hidden}
              variant="hero"
              className="text-[40px] text-white sm:text-[44px]"
            />
          </div>

          <div className="mt-2.5 flex justify-center">
            {spend.commissionBalance > 0 ? (
              <Link
                href="/referrals"
                className="font-num inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/15 px-2.5 py-[3px] text-[11px] font-semibold text-[#86efac]"
              >
                <span aria-hidden>↗</span>+{formatNaira(spend.commissionBalance, { compact: true })}{" "}
                rewards ready
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/22 bg-emerald-400/14 px-2.5 py-[3px] text-[11px] font-semibold text-[#86efac]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
                {operational}/{networkRows.length} networks live · Auto-refund
              </span>
            )}
          </div>
        </div>

        {/* Revolut 10 Circular Liquid-Glass Action Hub */}
        <div className="mt-5 grid grid-cols-4 gap-2">
          <Link
            href="/wallet?action=fund"
            className="pressable flex flex-col items-center gap-1.5"
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-full border border-white bg-[#f8f7f2] text-[#062a1d] shadow-[0_10px_22px_-10px_rgba(0,0,0,0.5)]">
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
            <span className="text-[11.5px] font-medium tracking-[-0.01em] text-white/90">
              Add money
            </span>
          </Link>

          <Link
            href="/wallet?action=send"
            className="pressable flex flex-col items-center gap-1.5"
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-full border border-white/22 bg-white/[0.13] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_8px_18px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M7 17 17 7M9 7h8v8" />
              </svg>
            </span>
            <span className="text-[11.5px] font-medium tracking-[-0.01em] text-white/90">
              Send
            </span>
          </Link>

          <Link
            href="/services?service=data"
            className="pressable flex flex-col items-center gap-1.5"
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-full border border-white/22 bg-white/[0.13] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_8px_18px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M4.5 11.5a11 11 0 0 1 15 0" />
                <path d="M7.8 14.8a6.5 6.5 0 0 1 8.4 0" />
                <circle cx="12" cy="18" r="1.3" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <span className="text-[11.5px] font-medium tracking-[-0.01em] text-white/90">
              Buy data
            </span>
          </Link>

          <Link
            href="/services?service=electricity"
            className="pressable flex flex-col items-center gap-1.5"
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-full border border-white/22 bg-white/[0.13] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_8px_18px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
              </svg>
            </span>
            <span className="text-[11.5px] font-medium tracking-[-0.01em] text-white/90">
              Pay bills
            </span>
          </Link>
        </div>
      </section>

      {/* ── Rising Warm Alabaster Sheet ── */}
      <div className="relative -mt-5 space-y-3 rounded-t-[28px] bg-[#f5f4ef] px-4 pb-6 pt-4 sm:px-5">
        {/* Adaptive One-Tap Repeat Strip */}
        <div className="no-scrollbar scroll-fade-x -mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-0.5 sm:-mx-5 sm:px-5">
          {repeatTx.length > 0 ? (
            repeatTx.map((tx) => (
              <Link
                key={tx.id}
                href={repeatHref(tx)}
                className="pressable flex shrink-0 snap-start items-center gap-2.5 rounded-[16px] border border-ink/[0.075] bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(6,28,20,0.03),0_8px_20px_-14px_rgba(6,28,20,0.16)]"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: txDotColor(tx) }}
                />
                <div className="min-w-0">
                  <p className="max-w-[126px] truncate text-[12.5px] font-semibold leading-tight text-ink">
                    {txTitle(tx)}
                  </p>
                  <p className="font-mono-num mt-0.5 text-[10px] text-ink/48">
                    {maskShortNumber(tx.phone || tx.meterNumber)} · Repeat
                  </p>
                </div>
                <span className="font-mono-num shrink-0 rounded-full bg-[#072d20] px-2.5 py-1 text-[10.5px] font-semibold text-white">
                  {formatNaira(tx.amount, { compact: true })}
                </span>
              </Link>
            ))
          ) : (
            <>
              <Link
                href="/services?service=data"
                className="pressable flex shrink-0 snap-start items-center gap-2.5 rounded-[16px] border border-ink/[0.075] bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(6,28,20,0.03),0_8px_20px_-14px_rgba(6,28,20,0.16)]"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#f5b800]" />
                <div>
                  <p className="text-[12.5px] font-semibold leading-tight text-ink">
                    MTN SME Data
                  </p>
                  <p className="mt-0.5 text-[10px] text-ink/48">Instant delivery</p>
                </div>
                <span className="font-mono-num rounded-full bg-[#072d20] px-2.5 py-1 text-[10.5px] font-semibold text-white">
                  Buy →
                </span>
              </Link>
              <Link
                href="/services?service=airtime"
                className="pressable flex shrink-0 snap-start items-center gap-2.5 rounded-[16px] border border-ink/[0.075] bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(6,28,20,0.03),0_8px_20px_-14px_rgba(6,28,20,0.16)]"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#e4002b]" />
                <div>
                  <p className="text-[12.5px] font-semibold leading-tight text-ink">
                    Quick Airtime
                  </p>
                  <p className="mt-0.5 text-[10px] text-ink/48">All networks</p>
                </div>
                <span className="font-mono-num rounded-full bg-[#072d20] px-2.5 py-1 text-[10.5px] font-semibold text-white">
                  Top up
                </span>
              </Link>
            </>
          )}
        </div>

        {/* 2-Column Restrained Monochrome Bento Pair */}
        <div className="grid grid-cols-[1.18fr_0.82fr] gap-2.5">
          {/* Services Card */}
          <div className="app-card p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink/45">
              Services
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              <Link
                href="/services?service=airtime"
                className="pressable flex items-center gap-1.5 rounded-[12px] border border-ink/[0.055] bg-[#f6f5f0] px-2.5 py-2.5 text-[11.5px] font-semibold whitespace-nowrap text-ink transition hover:border-green/30 hover:bg-white"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#0b4a33"
                  strokeWidth="2"
                  className="shrink-0"
                  aria-hidden
                >
                  <rect x="6" y="3" width="12" height="18" rx="2" />
                  <path d="M11 17h2" strokeLinecap="round" />
                </svg>
                <span>Airtime</span>
              </Link>
              <Link
                href="/services?service=cable"
                className="pressable flex items-center gap-1.5 rounded-[12px] border border-ink/[0.055] bg-[#f6f5f0] px-2.5 py-2.5 text-[11.5px] font-semibold whitespace-nowrap text-ink transition hover:border-green/30 hover:bg-white"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#0b4a33"
                  strokeWidth="2"
                  className="shrink-0"
                  aria-hidden
                >
                  <rect x="3" y="6" width="18" height="12" rx="2" />
                  <path d="M8 21h8" strokeLinecap="round" />
                </svg>
                <span>Cable TV</span>
              </Link>
              <Link
                href="/services?service=pins"
                className="pressable flex items-center gap-1.5 rounded-[12px] border border-ink/[0.055] bg-[#f6f5f0] px-2.5 py-2.5 text-[11.5px] font-semibold whitespace-nowrap text-ink transition hover:border-green/30 hover:bg-white"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#0b4a33"
                  strokeWidth="2"
                  className="shrink-0"
                  aria-hidden
                >
                  <path d="M12 3 2 8l10 5 10-5-10-5Z" />
                  <path d="M6 10.5v5.5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5" />
                </svg>
                <span>Exam Pins</span>
              </Link>
              <Link
                href="/schedules"
                className="pressable flex items-center gap-1.5 rounded-[12px] border border-ink/[0.055] bg-[#f6f5f0] px-2.5 py-2.5 text-[11.5px] font-semibold whitespace-nowrap text-ink transition hover:border-green/30 hover:bg-white"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#0b4a33"
                  strokeWidth="2"
                  className="shrink-0"
                  aria-hidden
                >
                  <path d="M21 12a9 9 0 1 1-2.6-6.4" strokeLinecap="round" />
                  <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>Auto-Pay</span>
              </Link>
              <Link
                href="/services?service=identity"
                className="pressable col-span-2 flex items-center justify-between gap-2 rounded-[12px] border border-green/20 bg-emerald-50/75 px-2.5 py-2 text-[11.5px] font-semibold text-[#072d20] transition hover:border-green/40 hover:bg-emerald-50"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#0f6b43"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="shrink-0"
                    aria-hidden
                  >
                    <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" />
                    <circle cx="8.5" cy="10.5" r="2" />
                    <path d="M5.5 16c.6-1.5 1.7-2.2 3-2.2s2.4.7 3 2.2" />
                    <path d="M14 10h4.5M14 13.2h3.2" />
                  </svg>
                  <span className="truncate">NIN, BVN &amp; CAC</span>
                </span>
                <span className="font-mono-num shrink-0 rounded-full bg-green/14 px-1.5 py-0.5 text-[9px] font-bold uppercase text-green">
                  New
                </span>
              </Link>
            </div>
          </div>

          {/* This Month Spend + Live Sparkline Card */}
          <Link
            href="/analytics"
            className="app-card pressable flex flex-col justify-between p-3.5 transition hover:border-green/30"
          >
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                This Month
              </p>
              <p className="font-num mt-1.5 text-[21px] font-bold leading-none tracking-[-0.04em] text-ink">
                {formatNaira(spend.monthlyTotal, { compact: true })}
              </p>
              <p className="font-num mt-1 text-[10.5px] font-semibold text-green">
                {spend.commissionBalance > 0
                  ? `Earned ${formatNaira(spend.commissionBalance, { compact: true })}`
                  : "Insights →"}
              </p>
            </div>
            <svg viewBox="0 0 120 34" className="mt-2 h-[34px] w-full" aria-hidden>
              <defs>
                <linearGradient id="mobSpendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#168653" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#168653" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={spark.area} fill="url(#mobSpendGrad)" />
              <path
                d={spark.line}
                fill="none"
                stroke="#168653"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </Link>
        </div>

        {/* Day-Grouped Activity Feed */}
        <section className="app-card p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">Recent activity</h2>
            <Link
              href="/history"
              className="text-xs font-semibold text-green hover:underline"
            >
              See all →
            </Link>
          </div>

          {recentTx.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ink/12 bg-[#f5f4ef]/60 px-4 py-5 text-center">
              <p className="text-xs font-semibold text-ink/70">
                No transactions yet
              </p>
              <p className="mt-1 text-[11px] text-ink/48">
                Add funds or purchase data to see instant receipts here.
              </p>
              <Link
                href="/wallet?action=fund"
                className="pressable mt-3 inline-flex h-8 items-center rounded-full bg-[#072d20] px-3.5 text-[11px] font-semibold text-white"
              >
                + Add money
              </Link>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {recentTx.slice(0, 4).map((tx) => {
                const badge = txBadge(tx);
                const credit = isCreditService(tx.service);
                return (
                  <li key={tx.id}>
                    <Link
                      href={`/history/${tx.orderRef}`}
                      className="flex items-center justify-between gap-2.5 rounded-xl py-0.5 transition active:opacity-75"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[10.5px] font-bold"
                          style={{ backgroundColor: badge.bg, color: badge.color }}
                        >
                          {badge.label}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold leading-tight text-ink">
                            {txTitle(tx)}
                          </p>
                          <p className="font-mono-num mt-0.5 truncate text-[10.5px] text-ink/48">
                            {txSubtitle(tx)} · {formatShortTxTime(tx.createdAt)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "font-num shrink-0 text-[13px] font-semibold tracking-[-0.02em]",
                          credit ? "text-green" : "text-ink"
                        )}
                      >
                        {credit ? "+" : "-"}
                        {formatNaira(tx.amount)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Compact Network Health & Account Shortcuts */}
        <section className="app-card p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                Network rails
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-green/10 px-2 py-0.5 font-mono-num text-[9.5px] font-semibold text-green">
                <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-green" />
                {operational}/{networkRows.length} live
              </span>
            </div>
            <div className="flex items-center gap-2">
              {networkRows.map((net) => (
                <span
                  key={net.code}
                  title={`${net.name} ${net.uptimePct.toFixed(1)}%`}
                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-ink/65"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor:
                        net.status === "OPERATIONAL"
                          ? NETWORK_COLORS[net.code]
                          : "#e5484d",
                    }}
                  />
                </span>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-ink/[0.06] pt-3">
            <Link
              href="/referrals"
              className="pressable flex items-center justify-between rounded-xl bg-[#f6f5f0] px-3 py-2 text-xs font-semibold text-ink"
            >
              <span>Referrals</span>
              <span className="text-ink/40" aria-hidden>→</span>
            </Link>
            <Link
              href="/agent"
              className="pressable flex items-center justify-between rounded-xl bg-[#f6f5f0] px-3 py-2 text-xs font-semibold text-ink/60"
            >
              <span>Agent &amp; API</span>
              <span className="font-mono-num rounded-full bg-amber/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#8a5608]">
                Soon
              </span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
