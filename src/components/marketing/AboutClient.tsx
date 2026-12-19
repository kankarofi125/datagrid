"use client";

import Link from "next/link";
import { BackButton } from "@/components/ui/BackButton";
import { Button } from "@/components/ui/Button";
import { HeroEnter, Reveal } from "@/components/motion/Reveal";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";

const PILLARS = [
  {
    code: "01",
    title: "Idempotent wallet ledger",
    body: "Every debit, refund, and funding webhook is double-entry logged with atomic balance locks so retries never double-charge your wallet.",
  },
  {
    code: "02",
    title: "Multi-provider failover",
    body: "Requests route across primary and fallback VTU adapters automatically. If every upstream fails, your wallet is refunded immediately.",
  },
  {
    code: "03",
    title: "Verified identity & PIN",
    body: "Nigerian phone and email verification, scrypt-hashed 4-digit purchase PINs, and optional email 2FA protect every naira.",
  },
  {
    code: "04",
    title: "Verifiable receipts & NDPA",
    body: "Every order generates a permanent status trail, shareable receipt reference, and data handling aligned with Nigeria Data Protection Act 2023.",
  },
];

export function AboutClient() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <MarketingHeader showMobileSubnav />

      <main id="main" className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-10 sm:py-14 lg:px-8 lg:py-16">
          <HeroEnter delay={0}>
            <div className="mb-4">
              <BackButton fallbackHref="/" label="Back to previous page" />
            </div>
            <div className="wallet-card relative overflow-hidden rounded-[28px] border border-white/10 p-6 text-paper sm:p-10 lg:p-12">
              <div className="grid items-end gap-8 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.2em] text-amber">
                    Infrastructure &amp; trust
                  </p>
                  <h1 className="font-display mt-3 text-[clamp(2.35rem,6vw,4.25rem)] leading-[0.94] text-paper">
                    BUILT FOR RELIABILITY.
                    <br />
                    <span className="text-amber">NOT GUESSWORK.</span>
                  </h1>
                  <p className="mt-4 max-w-xl text-sm leading-relaxed text-paper/78 sm:text-base">
                    DataGrid treats everyday Nigerian airtime, mobile data, and
                    utility payments like financial infrastructure — deterministic
                    wallet accounting, live carrier telemetry, and verifiable
                    receipts on every single order.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 lg:col-span-5">
                  {[
                    ["99.6%", "Measured network uptime"],
                    ["< 15s", "Typical bundle delivery"],
                    ["100%", "Auto-refund on failure"],
                    ["NDPA", "2023 privacy aligned"],
                  ].map(([metric, label]) => (
                    <div
                      key={label}
                      className="rounded-2xl border border-white/12 bg-white/[0.07] p-4"
                    >
                      <p className="font-mono-num text-2xl font-bold text-amber">
                        {metric}
                      </p>
                      <p className="mt-1 text-xs text-paper/72">{label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </HeroEnter>

          <Reveal delay={60}>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-12 lg:gap-5">
              {PILLARS.map((pillar) => (
                <article
                  key={pillar.code}
                  className="surface flex flex-col justify-between p-5 transition duration-200 hover:-translate-y-0.5 sm:p-6"
                >
                  <div>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-green/10 font-mono-num text-xs font-bold text-green">
                      {pillar.code}
                    </span>
                    <h2 className="mt-4 text-lg font-bold text-ink">
                      {pillar.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-ink/65">
                      {pillar.body}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </Reveal>

          <Reveal delay={120}>
            <div className="surface mt-8 flex flex-col items-start justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
              <div className="max-w-xl">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
                  Transparent policies
                </p>
                <h2 className="mt-1.5 text-xl font-bold text-ink">
                  Read our plain-language privacy and service commitments.
                </h2>
                <p className="mt-1.5 text-sm text-ink/62">
                  Google OAuth uses strictly minimal OpenID scopes, and every
                  transaction includes an exportable receipt trail.
                </p>
              </div>
              <div className="flex w-full flex-wrap gap-2.5 sm:w-auto sm:shrink-0">
                <Link href="/privacy" className="flex-1 sm:flex-none">
                  <Button variant="ghost" className="w-full">
                    Privacy Policy
                  </Button>
                </Link>
                <Link href="/signup" className="flex-1 sm:flex-none">
                  <Button className="w-full">Open wallet →</Button>
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
