import type { CSSProperties } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { ButtonLink } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";
import { H1, LEAD, SectionHead, WRAP } from "@/components/marketing/parts";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/cn";
import { siteHref } from "@/lib/domains";

const TRAIL = [
  { title: "Order created", detail: "Reference issued" },
  { title: "Wallet debited", detail: "Balance recorded" },
  { title: "Sent to provider", detail: "Status: Processing" },
  { title: "Delivered", detail: "Receipt ready" },
];

const PILLARS: { icon: IconName; title: string; body: string; wide?: boolean }[] = [
  {
    icon: "wallet",
    title: "A ledger for every naira",
    body: "Funding, debits and refunds are each recorded against your wallet. Purchases carry a unique key so a retry is not meant to charge you twice.",
    wide: true,
  },
  {
    icon: "swap",
    title: "Backup providers",
    body: "If one provider rejects an order outright, another can be tried. A definite failure returns the money to your wallet.",
  },
  {
    icon: "lock",
    title: "PIN and verification",
    body: "Phone and email are verified, purchase PINs are stored hashed, and you can turn on email two-factor sign-in.",
  },
  {
    icon: "receipt",
    title: "Receipts you can return to",
    body: "Each order keeps its reference and status history. Tokens and exam pins stay on the receipt, ready to copy, download or share.",
    wide: true,
  },
];

export function AboutClient() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <MarketingHeader />

      <main id="main" className="flex-1">
        <section className={cn(WRAP, "py-8 lg:py-14")}>
          {/* Installed app only: browsers have their own back button. */}
          <div className="mb-6 hidden [@media(display-mode:standalone)]:block">
            <BackButton fallbackHref="/" label="Back to previous page" />
          </div>

          <div className="motion-lg grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16">
            <div className="rise-group">
              <p className="eyebrow-pill">About {SITE_NAME}</p>
              <h1 className={cn(H1, "mt-5 text-balance")}>
                Know where <span className="block text-brand">your money is.</span>
              </h1>
              <p className={cn(LEAD, "mt-6 max-w-lg")}>
                {SITE_NAME} is a Nigerian app for data, airtime, electricity, cable TV, exam pins
                and identity slips. You pay from a wallet, and each order leaves a trail you can
                read.
              </p>
            </div>

            <div className="rise bezel" style={{ "--i": 2 } as CSSProperties}>
              <div className="bezel-inner steel-panel p-4 sm:p-8">
                <div className="surface p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[15px] font-semibold text-navy">An order, start to finish</p>
                    <span className="rounded-full bg-well px-2.5 py-1 text-[11px] font-semibold text-ink/60">
                      Example
                    </span>
                  </div>
                  <ol className="mt-5">
                    {TRAIL.map((step, i) => {
                      const last = i === TRAIL.length - 1;
                      return (
                        <li key={step.title} className="relative flex gap-4 pb-5 last:pb-0">
                          {!last && (
                            <span
                              aria-hidden
                              data-reveal="line-y"
                              className="grow-y absolute left-[15px] top-8 h-[calc(100%-2rem)] w-px bg-line-strong"
                              style={{ "--i": 20 + i * 5, transformOrigin: "top" } as CSSProperties}
                            />
                          )}
                          <span
                            aria-hidden
                            data-reveal="pop"
                            style={{ "--i": 10 + i * 3 } as CSSProperties}
                            className={cn(
                              "pop grid h-8 w-8 shrink-0 place-items-center rounded-full",
                              last ? "bg-success-soft text-success" : "bg-well text-navy"
                            )}
                          >
                            <Icon name="check" size={16} />
                          </span>
                          <span data-reveal="up">
                            <span className="block text-sm font-semibold text-navy">{step.title}</span>
                            <span className="block text-xs text-ink/60">{step.detail}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className={cn(WRAP, "py-12 lg:py-20")}>
          <SectionHead eyebrow="How we handle it" title="The parts you do not see" />
          <ul className="mt-10 grid gap-4 lg:grid-cols-12 lg:gap-5">
            {PILLARS.map((pillar) => (
              <li key={pillar.title} data-reveal="up" className={cn("bezel", pillar.wide ? "lg:col-span-7" : "lg:col-span-5")}>
                <article className="bezel-inner h-full p-5 sm:p-7">
                  <span className="icon-tile">
                    <Icon name={pillar.icon} />
                  </span>
                  <h3 className="mt-5 text-xl font-semibold tracking-[-0.015em] text-navy">{pillar.title}</h3>
                  <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink/72">{pillar.body}</p>
                </article>
              </li>
            ))}
          </ul>
        </section>

        <section className={cn(WRAP, "pb-16 lg:pb-24")}>
          <div data-reveal="up" className="navy-card flex flex-col gap-6 p-6 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <h2 className="text-2xl font-semibold tracking-[-0.015em]">Read the small print, in plain words</h2>
              <p className="mt-2 text-sm leading-relaxed text-steel-light">
                What we collect, how refunds work and what Google sign-in can see.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/privacy" variant="inverse" size="lg" pill>
                Privacy Policy
              </ButtonLink>
              <ButtonLink href="/terms" variant="inverse-ghost" size="lg" pill>
                Terms of Service
              </ButtonLink>
              <ButtonLink href={siteHref("/signup")} size="lg" pill arrow>
                Create account
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
