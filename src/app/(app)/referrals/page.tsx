"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MobileOnly, DesktopOnly, PageHeader } from "@/components/layout/Responsive";
import { MotionMobileHeader } from "@/components/motion/PageChrome";
import { Reveal } from "@/components/motion/Reveal";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";

type RefData = {
  referralCode: string;
  link: string;
  role: string;
  isAgent: boolean;
  agentSince: string | null;
  lifetimeVolume: number;
  agentThreshold: number;
  progressPct: number;
  commissionBalance: number;
  totalEarned: number;
  signupBonus: number;
  purchasePct: number;
  windowMonths?: number;
  referrals: { id: string; phone: string; joinedAt: string; volume: number }[];
  commissions: { id: string; kind: string; amount: number; createdAt: string }[];
};

export default function ReferralsPage() {
  const [data, setData] = useState<RefData | null>(null);
  const [copied, setCopied] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(() => {
    fetch("/api/referrals")
      .then((response) => {
        if (!response.ok) throw new Error("Referral request failed");
        return response.json();
      })
      .then(setData)
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function copyLink() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }

  async function shareInvite() {
    if (!data) return;
    const text = `Join me on DataGrid for fast Nigerian data, airtime, and bill payments: ${data.link}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "DataGrid Nigeria", text, url: data.link });
        return;
      } catch {
        // User cancelled or share unavailable — fall through cleanly.
        return;
      }
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Referrals are unavailable"
        message="Your referral data couldn’t be reached. Nothing has been changed."
        onRetry={() => {
          setLoadError(false);
          load();
        }}
      />
    );
  }

  if (!data) {
    return <SkeletonPage variant="referrals" />;
  }

  const body = (
    <div className="space-y-4 sm:space-y-6">
      <div className="wallet-card overflow-hidden rounded-[24px] p-5 text-white lg:p-7">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-[#f2a63d]">
            Your Referral Code
          </p>
          <span className="rounded-full border border-emerald-400/25 bg-emerald-400/15 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#86efac]">
            Up to {data.purchasePct}% Referral Reward
          </span>
        </div>
        <p className="font-num mt-2.5 text-3xl font-bold tracking-[-0.03em] text-white lg:text-[42px]">
          {data.referralCode}
        </p>
        <p className="mt-3 break-all rounded-xl border border-white/12 bg-white/[0.08] px-3.5 py-2.5 font-mono-num text-xs text-white/80">
          {data.link}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={copyLink}
            className="pressable inline-flex h-[42px] items-center justify-center rounded-[13px] bg-[#f9f8f3] px-5 text-[13px] font-bold text-[#052318] shadow-sm transition hover:bg-white"
          >
            {copied ? "Copied ✓" : "Copy link"}
          </button>
          <button
            type="button"
            onClick={shareInvite}
            className="pressable inline-flex h-[42px] items-center justify-center gap-1.5 rounded-[13px] border border-white/18 bg-white/12 px-5 text-[13px] font-semibold text-white transition hover:bg-white/18"
          >
            Share invite ↗
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
        <div className="app-card col-span-2 p-4 sm:col-span-1 lg:p-5">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/48">
            Commission wallet
          </p>
          <p className="font-num mt-1.5 text-2xl font-bold tracking-[-0.03em] text-green">
            {formatNaira(data.commissionBalance)}
          </p>
        </div>
        <div className="app-card p-4 lg:p-5">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/48">
            Total earned
          </p>
          <p className="font-num mt-1.5 text-xl font-bold tracking-[-0.03em] text-ink sm:text-2xl">
            {formatNaira(data.totalEarned, { compact: true })}
          </p>
        </div>
        <div className="app-card p-4 lg:p-5">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/48">
            Referrals
          </p>
          <p className="font-num mt-1.5 text-xl font-bold tracking-[-0.03em] text-ink sm:text-2xl">
            {data.referrals.length}
          </p>
        </div>
      </div>

      <div className="surface p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/55">
            Agent tier
          </p>
          <span
            className={cn(
              "font-mono-num rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
              data.isAgent ? "bg-green text-white" : "bg-ink/10 text-ink/70"
            )}
          >
            {data.isAgent ? "AGENT" : data.role}
          </span>
        </div>
        <p className="mt-2 text-sm text-ink/70">
          Wholesale rates + API keys unlock at{" "}
          <span className="font-mono-num font-semibold text-ink">
            {formatNaira(data.agentThreshold, { compact: true })}
          </span>{" "}
          lifetime volume.
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink/10">
          <div
            className="h-full rounded-full bg-green transition-all"
            style={{ width: `${data.progressPct}%` }}
          />
        </div>
        <p className="font-mono-num mt-2 text-xs text-ink/58">
          {formatNaira(data.lifetimeVolume, { compact: true })} /{" "}
          {formatNaira(data.agentThreshold, { compact: true })} ({data.progressPct.toFixed(0)}%)
        </p>
        {data.isAgent && (
          <Link href="/agent" className="mt-3 inline-flex min-h-9 items-center text-sm font-semibold text-green">
            Open agent desk →
          </Link>
        )}
      </div>

      <div className="surface p-4 text-sm text-ink/72 sm:p-5">
        <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/55">
          How referral rewards work
        </p>
        <ul className="mt-2.5 list-disc space-y-1.5 pl-4">
          {data.signupBonus > 0 && (
            <li>
              ₦{data.signupBonus.toLocaleString("en-NG")} one-time bonus after a
              referred user spends ₦500+ on services
            </li>
          )}
          <li>
            Earn up to {data.purchasePct}% commission on delivered VTU purchases
            made by people you invite for {data.windowMonths ?? 12} months
          </li>
          <li>
            Rewards credit your commission wallet and can be moved to your main
            wallet anytime
          </li>
        </ul>
      </div>

      {data.referrals.length > 0 && (
        <section>
          <h2 className="font-mono-num mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">
            Your referrals
          </h2>
          <ul className="surface divide-y divide-line overflow-hidden">
            {data.referrals.map((r) => (
              <li key={r.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <div>
                  <p className="font-mono-num font-semibold text-ink">{r.phone}</p>
                  <p className="font-mono-num text-[11px] text-ink/50">
                    {formatNigeriaDateTime(r.joinedAt, { dateOnly: true })}
                  </p>
                </div>
                <p className="font-mono-num font-semibold text-green">
                  {formatNaira(r.volume, { compact: true })}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.commissions.length > 0 && (
        <section>
          <h2 className="font-mono-num mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">
            Commission ledger
          </h2>
          <ul className="surface divide-y divide-line overflow-hidden">
            {data.commissions.map((c) => (
              <li key={c.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold text-ink">{c.kind.replace(/_/g, " ")}</p>
                  <p className="font-mono-num text-[11px] text-ink/50">
                    {formatNigeriaDateTime(c.createdAt)}
                  </p>
                </div>
                <p className="font-mono-num font-semibold text-green">
                  +{formatNaira(c.amount, { compact: true })}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );

  return (
    <>
      <MobileOnly>
        <div className="space-y-4 px-4 pb-6 pt-4 sm:px-5">
          <MotionMobileHeader kicker="Rewards" title="Referrals & Rewards" />
          <Reveal delay={60}>{body}</Reveal>
        </div>
      </MobileOnly>
      <DesktopOnly>
        <div className="px-7 py-6 xl:px-9">
          <PageHeader
            kicker="Rewards & Growth"
            title="Referrals & Rewards"
            description="Invite friends and earn ongoing referral commissions whenever they buy data, airtime, or bills."
          />
          <Reveal delay={100}>
            <div className="max-w-3xl">{body}</div>
          </Reveal>
        </div>
      </DesktopOnly>
    </>
  );
}
