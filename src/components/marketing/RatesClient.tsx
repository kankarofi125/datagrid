"use client";

import Link from "next/link";
import { BackButton } from "@/components/ui/BackButton";
import { HeroEnter, Reveal } from "@/components/motion/Reveal";
import { MarginCalculator } from "@/components/landing/MarginCalculator";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";
import type { ReactNode } from "react";

const CARRIER_LINKS = [
  { slug: "mtn", name: "MTN", dot: "#ffcc00", detail: "SME · CG · Gifting" },
  { slug: "glo", name: "Glo", dot: "#3dae2b", detail: "Gifting · CG" },
  { slug: "airtel", name: "Airtel", dot: "#e4002b", detail: "CG · SME · Retail" },
  { slug: "9mobile", name: "9mobile", dot: "#00a94f", detail: "Gifting · SME" },
] as const;

export function RatesClient({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <MarketingHeader showMobileSubnav />

      <main id="main" className="flex-1">
        <section className="mx-auto max-w-7xl px-4 py-10 sm:py-14 lg:px-8 lg:py-16">
          <HeroEnter delay={0}>
            <div className="mb-4">
              <BackButton fallbackHref="/" label="Back to previous page" />
            </div>
            <div className="max-w-2xl">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.2em] text-green">
                Live catalogue · Nigeria
              </p>
              <h1 className="font-display mt-2 text-[clamp(2.4rem,6vw,4.25rem)] leading-[0.94] text-ink">
                TRANSPARENT <span className="text-green">RATES.</span>
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-ink/65 sm:text-base">
                Compare live SME, Corporate Gifting, and retail bundles across
                all four Nigerian carriers. Zero hidden convenience fees.
              </p>
            </div>
          </HeroEnter>

          <div className="mt-8 grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
            <Reveal delay={40} className="min-w-0 lg:col-span-7">
              {children}
            </Reveal>
            <Reveal delay={100} className="min-w-0 lg:col-span-5">
              <MarginCalculator />
            </Reveal>
          </div>

          <Reveal delay={140}>
            <div className="mt-10">
              <p className="font-mono-num mb-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/55">
                Browse by network
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {CARRIER_LINKS.map((carrier) => (
                  <Link
                    key={carrier.slug}
                    href={`/rates/${carrier.slug}`}
                    className="surface surface-interactive flex items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: carrier.dot }}
                          aria-hidden
                        />
                        <span className="truncate text-sm font-bold text-ink">
                          {carrier.name}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono-num text-[10px] uppercase tracking-wider text-ink/52">
                        {carrier.detail}
                      </p>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-green" aria-hidden>
                      →
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
