"use client";

import { useState } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { MarketingPage } from "@/components/marketing/MarketingChrome";
import { H1, SectionHead } from "@/components/marketing/parts";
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

const SHORTCUTS: { href: string; glyph: GlyphName; title: string; sub: string }[] = [
  { href: siteHref("/history"), glyph: "activity", title: "Your orders", sub: "Receipts and disputes" },
  { href: "/rates", glyph: "data", title: "Data prices", sub: "Compare plans" },
  { href: siteHref("/settings"), glyph: "settings", title: "PIN and security", sub: "In your profile" },
  { href: "/privacy", glyph: "identity", title: "Privacy", sub: "Your data rights" },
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
    <MarketingPage>
      <section className="bento lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
        <div
          className={cn(
            "surface flex min-h-[20rem] flex-col justify-between gap-8 rounded-[26px] p-5 lg:min-h-[34rem] lg:rounded-[34px] lg:p-10"
          )}
        >
          <p className="num text-[15px] font-semibold text-ink/72">Open 07:00 to 22:00, Nigerian time</p>
          <h1 className={cn(H1, "rise")}>Order help, from a person</h1>
        </div>

        <div className="forest-card flex flex-col justify-between gap-8 rounded-[26px] p-5 lg:rounded-[34px] lg:p-8">
          <div>
            <h2 className="display text-[2rem] lg:text-[2.5rem]">{phone ? "Chat with us" : "Send a ticket"}</h2>
            <p className="mt-3 text-base leading-relaxed text-ink/72">
              {phone
                ? "Add your order reference and we can find the exact order. It starts with DG- and is on your receipt."
                : "Pick the order it is about and we can find it at once. Cannot log in? Write to the e-mail address at the bottom of this page."}
            </p>
          </div>
          <div className="space-y-3">
            {phone && (
              <Input
                label="Order reference (optional)"
                mono
                value={orderRef}
                onChange={(e) => setOrderRef(e.target.value)}
                placeholder="DG-20260101-XXXXXXXX"
              />
            )}
            <ButtonLink
              href={contactHref}
              {...(phone ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              size="lg"
              fullWidth
            >
              {phone && <Icon name="whatsapp" size={20} />}
              {phone ? "Open WhatsApp" : "Log in and send a ticket"}
            </ButtonLink>
          </div>
        </div>
      </section>

      <ul className="bento grid-cols-2 pt-gutter lg:grid-cols-4">
        {SHORTCUTS.map((item) => (
          <li key={item.href} data-reveal="up">
            <Link href={item.href} className="surface surface-interactive flex h-full min-h-36 flex-col justify-between p-4 lg:p-6">
              <Glyph name={item.glyph} size={30} cut="var(--card)" />
              <span>
                <span className="block text-[17px] font-bold tracking-[-0.02em]">{item.title}</span>
                <span className="mt-0.5 block text-[13px] text-ink/72">{item.sub}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <section aria-label="Quick answers" className="pt-24 lg:pt-36">
        <SectionHead title="Quick answers" />
        <dl className="bento lg:grid-cols-3">
          {GUIDES.map((g) => (
            <div key={g.q} data-reveal="up" className="surface p-5 lg:p-7">
              <dt className="display text-xl lg:text-2xl">{g.q}</dt>
              <dd className="mt-3 text-[15px] leading-relaxed text-ink/72">{g.a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </MarketingPage>
  );
}
