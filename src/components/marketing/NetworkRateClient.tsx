"use client";

import Link from "next/link";
import { HeroEnter, Reveal } from "@/components/motion/Reveal";
import { RateBoard } from "@/components/landing/RateBoard";
import { MarginCalculator } from "@/components/landing/MarginCalculator";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";

const CODE_ALIASES: Record<string, string> = {
  "9MOBILE": "NINEMOBILE",
  ETISALAT: "NINEMOBILE",
};

export function NetworkRateClient({ network }: { network: string }) {
  const code =
    CODE_ALIASES[network.toUpperCase()] || network.toUpperCase();
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <MarketingHeader showMobileSubnav />

      <main id="main" className="flex-1">
        <section className="mx-auto max-w-7xl px-4 py-10 sm:py-14 lg:px-8 lg:py-16">
          <HeroEnter delay={0}>
            <Link
              href="/rates"
              className="inline-flex min-h-9 items-center font-mono-num text-xs font-semibold uppercase tracking-wider text-green hover:underline"
            >
              ← All network rates
            </Link>
            <h1 className="font-display mt-3 text-[clamp(2.25rem,6vw,4rem)] leading-[0.94] text-ink">
              BUY <span className="text-green">{network}</span> DATA NIGERIA.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink/65 sm:text-base">
              Live {network} plans by bundle type — tap any plan to check out
              instantly with your DataGrid wallet.
            </p>
          </HeroEnter>

          <div className="mt-8 grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
            <Reveal delay={60} className="min-w-0 lg:col-span-7">
              <RateBoard lockedNetwork={code} />
            </Reveal>
            <Reveal delay={120} className="min-w-0 lg:col-span-5">
              <MarginCalculator />
            </Reveal>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
