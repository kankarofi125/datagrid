"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatNaira } from "@/lib/money";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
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
    return <SkeletonPage variant="referrals" />;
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
    <div className="mx-auto max-w-6xl px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9">
      <h1 className="sr-only">Referrals and rewards</h1>
      <div className="grid items-start gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="min-w-0 space-y-4 lg:col-span-8 lg:space-y-5">
          <section className="bezel rise">
            <div className="bezel-inner forest-card p-5 lg:p-7">
              <p className="text-[13px] font-medium text-moss-light">Your referral code</p>
              <p className="num mt-1 break-all text-4xl font-bold tracking-[0.02em] text-white lg:text-[44px]">
                {data.referralCode}
              </p>
              <p className="num mt-4 break-all rounded-control border border-white/12 bg-white/8 px-3.5 py-3 text-[13px] text-white">
                {data.link}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:flex">
                <Button type="button" variant="inverse" onClick={copyLink}>
                  <Icon name={copied ? "check" : "copy"} size={16} className={copied ? "pop [--i:0]" : undefined} />
                  <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
                </Button>
                <Button type="button" variant="inverse-ghost" onClick={shareInvite}>
                  <Icon name="share" size={16} />
                  Share invite
                </Button>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 lg:gap-5 xl:grid-cols-3">
            <div
              className="surface rise col-span-2 p-5 [--i:1] sm:col-span-1 lg:col-span-2 xl:col-span-1"
              data-reveal
            >
              <p className="text-xs text-ink/65">Commission wallet</p>
              <p className="num mt-1 text-2xl font-bold text-ink">
                {formatNaira(data.commissionBalance)}
              </p>
              {data.commissionBalance >= 1 && (
                <Link
                  href="/wallet"
                  className="mt-1 inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold text-brand lg:min-h-8"
                >
                  Move to wallet
                  <Icon name="chevron-right" size={14} />
                </Link>
              )}
            </div>
            <div className="surface rise p-5 [--i:2]" data-reveal>
              <p className="text-xs text-ink/65">Total earned</p>
              <p className="num mt-1 text-2xl font-bold text-ink">
                {formatNaira(data.totalEarned, { compact: true })}
              </p>
            </div>
            <div className="surface rise p-5 [--i:3]" data-reveal>
              <p className="text-xs text-ink/65">People referred</p>
              <p className="num mt-1 text-2xl font-bold text-ink">{referralCount}</p>
            </div>
          </div>

          <section className="surface overflow-hidden">
            <h2 className="rise px-5 pb-2 pt-5 text-base font-semibold text-ink [--i:4]" data-reveal>
              Your referrals
            </h2>
            {data.referrals.length === 0 ? (
              <div className="rise flex flex-col items-center px-6 pb-8 pt-4 text-center [--i:5]" data-reveal>
                <span className="icon-tile">
                  <Icon name="users" />
                </span>
                <p className="mt-3 max-w-xs text-[13px] leading-relaxed text-ink/65">
                  No one has joined with your link yet. Share it to get started.
                </p>
              </div>
            ) : (
              <ul>
                {data.referrals.map((r, index) => (
                  <li key={r.id} className="rise" style={step(5 + index)} data-reveal>
                    <div className="list-row px-5">
                      <span className="icon-tile shrink-0">
                        <Icon name="user" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="num text-sm font-semibold text-ink">{r.phone}</p>
                        <p className="num text-xs text-ink/65">
                          Joined {formatNigeriaDateTime(r.joinedAt, { dateOnly: true })}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="num text-sm font-semibold text-ink">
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
            <section className="surface overflow-hidden">
              <h2 className="rise px-5 pb-2 pt-5 text-base font-semibold text-ink [--i:5]" data-reveal>
                Commission history
              </h2>
              <ul>
                {data.commissions.map((c, index) => (
                  <li key={c.id} className="rise" style={step(6 + index)} data-reveal>
                    <div className="list-row px-5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink">{sentenceCase(c.kind)}</p>
                        <p className="num text-xs text-ink/65">
                          {formatNigeriaDateTime(c.createdAt)}
                        </p>
                      </div>
                      <p className="num text-sm font-semibold text-success">
                        +{formatNaira(c.amount, { compact: true })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-4 lg:space-y-5">
          <section className="surface rise p-5 [--i:2]" data-reveal>
            <h2 className="text-base font-semibold text-ink">How it works</h2>
            <ol className="mt-4 space-y-4">
              {steps.map((step, i) => (
                <li key={step.title} className="flex gap-3">
                  <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full bg-well text-sm font-bold text-ink">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{step.title}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-ink/65">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="surface rise p-5 [--i:3]" data-reveal>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Agent tier</h2>
              <Pill tone={data.isAgent ? "success" : "info"}>
                {data.isAgent ? "Agent" : "Not yet"}
              </Pill>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-ink/65">
              Wholesale rates unlock at{" "}
              <span className="num font-semibold text-ink">
                {formatNaira(data.agentThreshold, { compact: true })}
              </span>{" "}
              lifetime spend.{!isAgentApiEnabled() && " The developer API is coming soon."}
            </p>
            <div
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-well"
              role="progressbar"
              aria-label="Progress to agent tier"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(data.progressPct)}
            >
              <div className="h-full origin-left" data-reveal="line-x">
                <div
                  className="grow-x h-full rounded-full bg-success"
                  style={{ width: `${data.progressPct}%` }}
                />
              </div>
            </div>
            <p className="num mt-2 text-xs text-ink/65">
              {formatNaira(data.lifetimeVolume, { compact: true })} of{" "}
              {formatNaira(data.agentThreshold, { compact: true })} ({data.progressPct.toFixed(0)}%)
            </p>
            {data.isAgent && (
              <ButtonLink href="/agent" variant="ghost" fullWidth className="mt-4">
                Open agent tools
              </ButtonLink>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function sentenceCase(value: string) {
  const text = value.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
