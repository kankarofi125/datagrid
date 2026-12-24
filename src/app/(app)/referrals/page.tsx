"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatNaira } from "@/lib/money";
import { LoadFailure } from "@/components/ui/Skeleton";
import { ReferralsSkeleton } from "@/components/referrals/ReferralsSkeleton";
import { PageShell } from "@/components/motion/PageChrome";
import { Glyph } from "@/components/ui/Glyph";
import { Squares } from "@/components/ui/Squares";
import { cn } from "@/lib/cn";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/settings/SettingsUI";
import { isAgentApiEnabled } from "@/lib/features";
import { SITE_NAME } from "@/lib/site";
import { step } from "@/components/layout/motion";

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
    const text = `Join me on ${SITE_NAME} for fast Nigerian data, airtime, and bill payments: ${data.link}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: SITE_NAME, text, url: data.link });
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
    return <ReferralsSkeleton />;
  }

  const months = data.windowMonths ?? 12;
  const steps = [
    { title: "Share your link", text: "Send it to a friend, family member or customer." },
    {
      title: "They sign up and buy",
      text:
        data.signupBonus > 0
          ? `You get a one-time ₦${data.signupBonus.toLocaleString("en-NG")} after they spend ₦500 or more on services.`
          : "Their account is linked to yours when they join with your link.",
    },
    {
      title: "You earn",
      text: `Up to ${data.purchasePct}% of their delivered purchases for ${months} months, paid into your commission wallet.`,
    },
  ];
  // The API returns at most the 50 newest referrals.
  const referralCount = data.referrals.length >= 50 ? "50+" : String(data.referrals.length);

  return (
    <PageShell>
      <h1 className="sr-only">Referrals and rewards</h1>
      <div className="bento lg:grid-cols-12 lg:items-start">
        <section className="forest-card grid-mark rise p-5 lg:col-span-7 lg:self-stretch lg:p-8 xl:col-span-8">
          <p className="text-[15px] font-semibold text-ink/72">Your referral code</p>
          <p
            className={cn(
              "display mt-3 break-all text-ink",
              data.referralCode.length > 10 ? "text-[clamp(1.5rem,7vw,3rem)]" : "text-[clamp(2.25rem,11vw,4rem)]"
            )}
          >
            {data.referralCode}
          </p>
          <p className="num mt-6 break-all rounded-control bg-well px-4 py-3 text-[13px] text-ink">
            {data.link}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
            <Button type="button" size="lg" onClick={shareInvite}>
              <Icon name="share" size={16} />
              Share invite
            </Button>
            <Button type="button" size="lg" variant="inverse-ghost" onClick={copyLink}>
              <Icon name={copied ? "check" : "copy"} size={16} className={copied ? "pop [--i:0]" : undefined} />
              <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
            </Button>
          </div>
        </section>

        <section aria-label="Earnings" className="surface rise flex flex-col p-5 lg:col-span-5 lg:self-stretch lg:p-6 xl:col-span-4" style={step(1)}>
          <Glyph name="wallet" size={32} />
          <p className="mt-4 text-[13px] font-semibold text-ink/65">Commission wallet</p>
          <p className="display num mt-1 break-words text-[40px] text-ink">
            {formatNaira(data.commissionBalance)}
          </p>
          {data.commissionBalance >= 1 && (
            <Link
              href="/wallet"
              className="mt-1 inline-flex min-h-11 items-center gap-1 self-start text-[13px] font-bold text-brand"
            >
              Move to wallet
              <Icon name="chevron-right" size={14} />
            </Link>
          )}
          <div className="mt-auto grid grid-cols-2 gap-2 pt-5">
            <div className="rounded-control bg-well p-3">
              <p className="display num truncate text-[22px] text-ink">
                {formatNaira(data.totalEarned, { compact: true })}
              </p>
              <p className="mt-1 text-xs text-ink/65">Total earned</p>
            </div>
            <div className="rounded-control bg-well p-3">
              <p className="display num text-[22px] text-ink">{referralCount}</p>
              <p className="mt-1 text-xs text-ink/65">People referred</p>
            </div>
          </div>
        </section>

        <div className="min-w-0 space-y-gutter lg:col-span-7 xl:col-span-8">
          <section className="surface rise overflow-hidden" style={step(2)}>
            <h2 className="px-5 pb-2 pt-5 text-[17px] font-bold tracking-[-0.02em] text-ink">
              Your referrals
            </h2>
            {data.referrals.length === 0 ? (
              <p className="px-5 pb-6 text-[13px] leading-snug text-ink/65">
                No one has joined with your link yet. Share it to get started.
              </p>
            ) : (
              <ul>
                {data.referrals.map((r) => (
                  <li key={r.id}>
                    <div className="list-row px-5">
                      <div className="min-w-0 flex-1">
                        <p className="num text-[15px] font-bold text-ink">{r.phone}</p>
                        <p className="num text-xs text-ink/65">
                          Joined {formatNigeriaDateTime(r.joinedAt, { dateOnly: true })}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="num text-sm font-bold text-ink">
                          {formatNaira(r.volume, { compact: true })}
                        </p>
                        <p className="text-xs text-ink/65">spent</p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {data.commissions.length > 0 && (
            <section className="surface rise overflow-hidden" style={step(3)}>
              <h2 className="px-5 pb-2 pt-5 text-[17px] font-bold tracking-[-0.02em] text-ink">
                Commission history
              </h2>
              <ul>
                {data.commissions.map((c) => (
                  <li key={c.id}>
                    <div className="list-row px-5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-ink">{sentenceCase(c.kind)}</p>
                        <p className="num text-xs text-ink/65">{formatNigeriaDateTime(c.createdAt)}</p>
                      </div>
                      <p className="num text-sm font-bold text-success">
                        +{formatNaira(c.amount, { compact: true })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-gutter lg:col-span-5 xl:col-span-4">
          <section className="moss-panel rise p-5 lg:p-6" style={step(3)}>
            <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">How it works</h2>
            <ol className="mt-4 space-y-4">
              {steps.map((item, i) => (
                <li key={item.title} className="flex gap-3">
                  <Squares lit={(i + 1) as 1 | 2 | 3} className="mt-0.5 shrink-0 text-base" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">{item.title}</p>
                    <p className="mt-0.5 text-[13px] leading-snug text-ink/72">{item.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="surface rise p-5 lg:p-6" style={step(4)}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Agent tier</h2>
              <Pill tone={data.isAgent ? "success" : "info"}>{data.isAgent ? "Agent" : "Not yet"}</Pill>
            </div>
            <p className="mt-2 text-[13px] leading-snug text-ink/65">
              Wholesale rates unlock at{" "}
              <span className="num font-bold text-ink">
                {formatNaira(data.agentThreshold, { compact: true })}
              </span>{" "}
              lifetime spend.{!isAgentApiEnabled() && " The developer API is coming soon."}
            </p>
            <div
              className="mt-3 h-3 overflow-hidden rounded-[4px] bg-well"
              role="progressbar"
              aria-label="Progress to agent tier"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(data.progressPct)}
            >
              <div className="grow-x h-full rounded-[4px] bg-success" style={{ width: `${data.progressPct}%` }} />
            </div>
            <p className="num mt-2 text-xs text-ink/65">
              {formatNaira(data.lifetimeVolume, { compact: true })} of{" "}
              {formatNaira(data.agentThreshold, { compact: true })} ({data.progressPct.toFixed(0)}%)
            </p>
            {data.isAgent && (
              <ButtonLink href="/agent" variant="soft" fullWidth className="mt-4">
                Open agent tools
              </ButtonLink>
            )}
          </section>
        </div>
      </div>
    </PageShell>
  );
}

function sentenceCase(value: string) {
  const text = value.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
