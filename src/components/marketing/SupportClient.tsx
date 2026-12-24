"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { BackButton } from "@/components/ui/BackButton";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";
import { H1, LEAD, WRAP } from "@/components/marketing/parts";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/cn";
import { siteHref } from "@/lib/domains";

const GUIDES = [
  {
    q: "Order still showing Processing?",
    a: "The network has not given a final answer yet. We keep asking, and the order changes to Delivered or Refunded by itself. After 24 hours without an answer, the money goes back to your wallet.",
  },
  {
    q: "Wallet funding not reflecting?",
    a: "Transfers to your dedicated account number are credited once settlement clears. Open Wallet and refresh, or send us your payment reference.",
  },
  {
    q: "Need an electricity token again?",
    a: "Sign in and open your activity. Meter tokens and exam PINs stay saved on the receipt, where you can copy them.",
  },
];

const SHORTCUTS: { href: string; icon: IconName; title: string; sub: string }[] = [
  { href: siteHref("/history"), icon: "receipt", title: "Order receipts", sub: "Track or dispute an order" },
  { href: "/rates", icon: "data", title: "Data prices", sub: "Compare plans" },
  { href: siteHref("/settings"), icon: "shield", title: "PIN and security", sub: "Manage your account" },
  { href: "/privacy", icon: "lock", title: "Privacy", sub: "Your data rights" },
];

export function SupportClient({ phone }: { phone: string | null }) {
  const [orderRef, setOrderRef] = useState("");
  const cleanRef = orderRef.trim();
  const waMessage = cleanRef
    ? `Hi ${SITE_NAME} support — I need help with order ${cleanRef}`
    : `Hi ${SITE_NAME} support — I need help with my account`;
  // Without a WhatsApp number, questions go in as a ticket from the account they are about.
  const contactHref = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(waMessage)}`
    : siteHref("/help");

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <MarketingHeader />

      <main id="main" className="flex-1">
        <div className={cn(WRAP, "py-8 lg:py-14")}>
          {/* Installed app only: browsers have their own back button. */}
          <div className="mb-6 hidden [@media(display-mode:standalone)]:block">
            <BackButton fallbackHref="/" label="Back to previous page" />
          </div>

          <div className="motion-lg grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16">
            <div className="rise-group">
              <p className="eyebrow-pill">Support</p>
              <h1 className={cn(H1, "mt-5 text-balance")}>
                Order help, <span className="block text-brand">from a person.</span>
              </h1>
              <p className={cn(LEAD, "mt-6 max-w-lg")}>
                {phone
                  ? "Chat with us on WhatsApp. Add your order reference and we can find the exact order."
                  : "Send us a ticket from your account. Pick the order it is about and we can find it at once."}
              </p>
              <p className="mt-6 flex items-center gap-2 text-sm font-medium text-forest">
                <Icon name="clock" size={18} className="text-moss" />
                Support hours: <span className="num">07:00 – 22:00 WAT</span>
              </p>
            </div>

            <div data-reveal="up" className="rise bezel" style={{ "--i": 2 } as CSSProperties}>
              <div className="bezel-inner p-5 sm:p-8">
                <span className="icon-tile">
                  <Icon name={phone ? "whatsapp" : "mail"} />
                </span>
                <h2 className="mt-4 text-xl font-semibold text-forest">
                  {phone ? "Start a support chat" : "Send a ticket"}
                </h2>
                {phone ? (
                  <>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink/72">
                      The reference starts with <span className="num font-semibold">DG-</span> and is
                      on your receipt. You can leave it empty.
                    </p>
                    <div className="mt-5">
                      <Input
                        label="Order reference (optional)"
                        mono
                        value={orderRef}
                        onChange={(e) => setOrderRef(e.target.value)}
                        placeholder="DG-20260101-XXXXXXXX"
                      />
                    </div>
                  </>
                ) : (
                  <p className="mt-1.5 text-sm leading-relaxed text-ink/72">
                    Log in first. Cannot log in? Write to the e-mail address at the bottom of this page.
                  </p>
                )}
                <a
                  href={contactHref}
                  {...(phone ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="pressable mt-4 flex h-12 items-center justify-center gap-2 rounded-full bg-brand px-5 text-[15px] font-semibold text-white shadow-brand hover:bg-brand-hover"
                >
                  {phone ? "Open WhatsApp chat" : "Log in and send a ticket"}
                  <Icon name={phone ? "external" : "chevron-right"} size={18} />
                </a>
              </div>
            </div>
          </div>

          <ul className="mt-12 grid gap-3 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4 lg:gap-5">
            {SHORTCUTS.map((item, i) => (
              <li key={item.href} data-reveal="up" className="rise" style={{ "--i": i + 4 } as CSSProperties}>
                <Link href={item.href} className="surface surface-interactive flex h-full items-center gap-4 p-4 sm:p-5 lg:flex-col lg:items-start">
                  <span className="icon-tile">
                    <Icon name={item.icon} />
                  </span>
                  <span>
                    <span className="block text-[15px] font-semibold text-forest">{item.title}</span>
                    <span className="block text-xs text-ink/60">{item.sub}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <section aria-labelledby="quick-answers" className="mt-12 grid gap-6 pb-8 lg:mt-20 lg:grid-cols-12 lg:gap-12">
            <h2 id="quick-answers" data-reveal="up" className="text-2xl font-semibold tracking-[-0.015em] text-forest lg:col-span-4">
              Quick answers
            </h2>
            <dl data-reveal="up" className="surface divide-y divide-line lg:col-span-8">
              {GUIDES.map((g) => (
                <div key={g.q} className="p-5 sm:px-7">
                  <dt className="text-base font-semibold text-forest">{g.q}</dt>
                  <dd className="mt-2 text-sm leading-relaxed text-ink/72">{g.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
