import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { Icon } from "@/components/ui/Icon";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";
import { CARRIERS, H1, LEAD, WRAP } from "@/components/marketing/parts";
import { cn } from "@/lib/cn";

const NOTES = [
  {
    title: "Check the plan type",
    body: "SME, corporate gifting and gifting plans can differ in price and validity on the same network.",
  },
  {
    title: "Check the number",
    body: "A delivered bundle cannot be recalled, so confirm the recipient and network before you pay.",
  },
  {
    title: "Prices can change",
    body: "The amount shown when you confirm with your PIN is the amount your wallet is debited.",
  },
];

export function RatesClient({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <MarketingHeader />

      <main id="main" className="flex-1">
        <div className={cn(WRAP, "py-8 lg:py-14")}>
          {/* Installed app only: browsers have their own back button. */}
          <div className="mb-6 hidden [@media(display-mode:standalone)]:block">
            <BackButton fallbackHref="/" label="Back to previous page" />
          </div>

          <div className="motion-lg grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-12">
            <div className="rise-group lg:col-span-6">
              <p className="eyebrow-pill">Data prices</p>
              <h1 className={cn(H1, "mt-5 text-balance")}>
                Every plan, <span className="block text-brand">one clear price.</span>
              </h1>
              <p className={cn(LEAD, "mt-5 max-w-lg")}>
                Compare data bundles on MTN, Airtel, Glo and 9mobile. These are retail prices from
                our live catalogue.
              </p>
            </div>

            <nav aria-label="Browse by network" className="lg:col-span-6">
              <ul className="grid grid-cols-2 gap-3 sm:gap-4">
                {CARRIERS.map((carrier, i) => (
                  <li
                    key={carrier.slug}
                    data-reveal="up"
                    className="rise"
                    style={{ "--i": i + 2 } as CSSProperties}
                  >
                    <Link
                      href={`/rates/${carrier.slug}`}
                      className="surface surface-interactive flex min-h-20 items-center justify-between gap-3 p-4 sm:p-5"
                    >
                      <span>
                        <span className="flex items-center gap-2 text-base font-semibold text-forest">
                          <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", carrier.dot)} />
                          {carrier.name}
                        </span>
                        <span className="mt-1 block text-xs text-ink/60">Data plans</span>
                      </span>
                      <Icon name="arrow-up-right" className="text-ink/40" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="mt-10">{children}</div>

          <ul className="mt-10 grid gap-6 border-t border-line pt-8 md:grid-cols-3 md:gap-8">
            {NOTES.map((note) => (
              <li key={note.title} data-reveal="up">
                <h2 className="flex items-center gap-2 text-[15px] font-semibold text-forest">
                  <Icon name="info" size={18} className="text-moss" />
                  {note.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink/72">{note.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
