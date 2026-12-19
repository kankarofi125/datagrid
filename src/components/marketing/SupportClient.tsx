"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { BackButton } from "@/components/ui/BackButton";
import { Input } from "@/components/ui/Input";
import { HeroEnter, Reveal } from "@/components/motion/Reveal";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";

const GUIDES = [
  {
    q: "Order still showing Processing?",
    a: "Most orders settle within 15 seconds. If a provider delays, our reconciliation job automatically completes or refunds your wallet.",
  },
  {
    q: "Wallet funding not reflecting?",
    a: "Bank transfers to your dedicated PalmPay account credit automatically once settlement clears. Open Wallet and refresh, or send your reference on WhatsApp.",
  },
  {
    q: "Need an electricity token again?",
    a: "Sign in and open History — every meter token and exam PIN stays permanently saved and copyable on your receipt.",
  },
];

export function SupportClient({ phone }: { phone: string }) {
  const [orderRef, setOrderRef] = useState("");
  const cleanRef = orderRef.trim();
  const waMessage = cleanRef
    ? `Hi DataGrid support — I need help with order ${cleanRef}`
    : "Hi DataGrid support — I need help with my account";
  const waHref = `https://wa.me/${phone}?text=${encodeURIComponent(waMessage)}`;

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <MarketingHeader showMobileSubnav />

      <main id="main" className="flex-1 overflow-x-clip">
        <section className="mx-auto max-w-6xl px-4 py-8 sm:py-14 lg:px-8 lg:py-16">
          <HeroEnter delay={0}>
            <div className="mb-4">
              <BackButton fallbackHref="/" label="Back to previous page" />
            </div>
            <div className="max-w-2xl">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.2em] text-green">
                Customer support · WAT
              </p>
              <h1 className="font-display mt-2 text-[clamp(2.35rem,6vw,4rem)] leading-[0.94] text-ink">
                REAL HUMANS.
                <br />
                <span className="text-green">FAST RESOLUTION.</span>
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-ink/65 sm:text-base">
                WhatsApp is our primary support desk. Include an order reference
                below so our team can pull up your exact ledger trail immediately.
              </p>
            </div>
          </HeroEnter>

          <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
            <Reveal delay={50} className="min-w-0 lg:col-span-6">
              <div className="wallet-card min-w-0 overflow-hidden rounded-[24px] border border-white/10 p-5 text-paper sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#25D366]/35 bg-[#25D366]/15 px-3 py-1 font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#86edb0]">
                    <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#25D366]" />
                    WhatsApp Live Desk
                  </span>
                  <span className="font-mono-num text-[10px] text-paper/65">
                    07:00 – 22:00 WAT
                  </span>
                </div>

                <h2 className="mt-4 text-xl font-bold text-paper">
                  Start a support chat
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-paper/75">
                  Optional: paste your DataGrid order reference (e.g.{" "}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono-num text-xs text-amber">
                    DG-…
                  </code>
                  ) to pre-fill your WhatsApp message.
                </p>

                <div className="mt-5 rounded-2xl bg-white p-4 text-ink">
                  <Input
                    label="Order reference (optional)"
                    mono
                    value={orderRef}
                    onChange={(e) => setOrderRef(e.target.value)}
                    placeholder="DG-2026-…"
                  />
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 block"
                  >
                    <Button
                      fullWidth
                      size="lg"
                      className="bg-[#1fa855] hover:bg-[#199349]"
                    >
                      Open WhatsApp Support →
                    </Button>
                  </a>
                </div>
              </div>
            </Reveal>

            <Reveal delay={110} className="min-w-0 space-y-4 lg:col-span-6">
              <div className="surface min-w-0 p-4 sm:p-6">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
                  Self-service shortcuts
                </p>
                <div className="mt-3.5 grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
                  {[
                    { href: "/history", title: "Order receipts", sub: "Track & dispute" },
                    { href: "/rates", title: "Live data rates", sub: "Compare plans" },
                    { href: "/settings", title: "PIN & 2FA", sub: "Account security" },
                    { href: "/privacy", title: "Privacy & NDPA", sub: "Data rights" },
                  ].map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="pressable min-w-0 rounded-xl border border-line bg-paper/75 p-3.5 transition hover:border-green/35 hover:bg-white"
                    >
                      <p className="truncate text-sm font-bold text-ink">{item.title}</p>
                      <p className="mt-0.5 truncate font-mono-num text-[10px] uppercase tracking-wider text-ink/55">
                        {item.sub}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="surface min-w-0 p-4 sm:p-6">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
                  Quick answers
                </p>
                <dl className="mt-3.5 divide-y divide-line">
                  {GUIDES.map((g) => (
                    <div key={g.q} className="py-3 first:pt-0 last:pb-0">
                      <dt className="text-sm font-bold text-ink">{g.q}</dt>
                      <dd className="mt-1 text-xs leading-relaxed text-ink/65 sm:text-sm">
                        {g.a}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
