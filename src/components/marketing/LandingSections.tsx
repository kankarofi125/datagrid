import type { ReactNode } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { H2, SectionHead } from "@/components/marketing/parts";
import { API_ORIGIN, ROOT_DOMAIN, siteHref } from "@/lib/domains";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/cn";

const BIG = "rounded-[26px] lg:rounded-[34px]";

const STEPS: { glyph: GlyphName; title: string; body: string }[] = [
  { glyph: "identity", title: "Sign up", body: "Verify your phone number and choose a 4‑digit PIN." },
  { glyph: "add", title: "Add money", body: "Transfer to an account number made for you, or use another way in your wallet." },
  { glyph: "buy", title: "Buy", body: "Check the details, enter your PIN and follow the order until it is delivered." },
];

export function HowItWorks({ className }: { className?: string }) {
  return (
    <section id="how" className={className}>
      <SectionHead title="Three steps, then you are set" />
      <ol className="bento md:grid-cols-3">
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            data-reveal="up"
            data-reveal-delay={i * 90}
            className={cn("surface flex min-h-52 flex-col justify-between gap-8 p-5 lg:min-h-80 lg:p-8", BIG)}
          >
            <Glyph name={step.glyph} size={48} lit cut="var(--card)" />
            <div>
              <h3 className="display text-[2rem] lg:text-[2.75rem]">{step.title}</h3>
              <p className="mt-2 max-w-sm text-[15px] leading-normal text-ink/72 lg:text-base">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

const OUTCOMES = [
  {
    name: "Delivered",
    square: "bg-success-bright",
    body: "The provider confirms. Any token or PIN is saved on the receipt.",
  },
  {
    name: "Refunded",
    square: "bg-brand",
    body: "The order failed. The money is back in your wallet, and the receipt says so.",
  },
  {
    name: "Processing",
    square: "bg-info",
    body: "No clear answer yet. We keep asking. After 24 hours without one, you get your money back.",
  },
];

export function FailureTimeline({ className }: { className?: string }) {
  return (
    <section id="why" className={className}>
      <div data-reveal="up" className={cn("forest-card grid gap-10 p-5 py-9 lg:grid-cols-2 lg:gap-16 lg:p-12", BIG)}>
        <div className="flex flex-col justify-between gap-6">
          <h2 className={H2}>When an order fails, your money comes back</h2>
          <p className="max-w-md text-base leading-relaxed text-ink/72 lg:text-lg">
            Networks and billers do not always answer. If one provider says no, a backup can be tried. Every order
            then ends in one of these ways.
          </p>
        </div>
        <ul className="bento content-end">
          {OUTCOMES.map((outcome) => (
            <li key={outcome.name} className="rounded-[20px] bg-well p-4 lg:p-6">
              <p className="display flex items-center gap-3 text-xl lg:text-2xl">
                <span aria-hidden className={cn("h-4 w-4 rounded-[5px]", outcome.square)} />
                {outcome.name}
              </p>
              <p className="mt-2 text-[15px] leading-normal text-ink/80">{outcome.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function AgentsApi({ enabled, className }: { enabled: boolean; className?: string }) {
  const sample = `curl -X POST ${API_ORIGIN}/v1/data \\
  -H "Authorization: Bearer dg_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{
    "phone": "08030000000",
    "planId": "PLAN_ID",
    "pin": "••••",
    "idempotencyKey": "order-001"
  }'`;

  return (
    <section id="agents" className={className}>
      <div className="bento lg:grid-cols-2">
        <div data-reveal="up" className={cn("moss-panel flex flex-col justify-between gap-8 p-5 py-8 lg:p-10", BIG)}>
          <Glyph name="agent" size={48} lit cut="var(--sage)" />
          <div>
            <h2 className={cn(H2, "lg:text-[clamp(2.5rem,3.6vw,3.5rem)]")}>
              {enabled ? `Selling to others? Build on ${SITE_NAME}` : "Selling to others? This is coming"}
            </h2>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-ink/80">
              {enabled
                ? "Agent prices once your volume qualifies, and orders from your own system with keys you can revoke at any time."
                : "Agent prices and API keys are not open yet. This is the shape of the API we are preparing."}
            </p>
            <div className="mt-7">
              {enabled ? (
                <ButtonLink href={siteHref("/signup")} variant="secondary" size="lg" arrow>
                  Create an account
                </ButtonLink>
              ) : (
                <ButtonLink href="/support" variant="secondary" size="lg" arrow>
                  Ask about agent access
                </ButtonLink>
              )}
            </div>
          </div>
        </div>

        <figure data-reveal="up" data-reveal-delay="120" className={cn("forest-card flex min-w-0 flex-col p-5 lg:p-10", BIG)}>
          <figcaption className="flex items-center justify-between gap-3 text-[13px]">
            <span className="font-code font-semibold">POST /v1/data</span>
            <span className="font-code text-ink/72">api.{ROOT_DOMAIN}</span>
          </figcaption>
          <pre
            tabIndex={0}
            aria-label="Example API request"
            className="font-code my-auto overflow-x-auto py-8 text-[13px] leading-relaxed lg:text-sm"
          >
            <code>{sample}</code>
          </pre>
          <p className="font-code rounded-[16px] bg-well px-4 py-3 text-xs leading-relaxed text-success">
            ok · orderRef · status · amount · phone · balance
          </p>
        </figure>
      </div>
    </section>
  );
}

const FAQS: { q: string; a: ReactNode }[] = [
  {
    q: "Do I need an account?",
    a: "Yes. Purchases are paid from your wallet, so you sign up, verify your details and set a 4-digit purchase PIN first. Creating an account is free.",
  },
  {
    q: "How do I add money?",
    a: "Open your wallet. You can transfer to a dedicated account number issued for you, or use another funding option shown there. The wallet is a balance for purchases on the platform, not a bank account.",
  },
  {
    q: "How long does delivery take?",
    a: "It depends on the network or biller. The order shows Processing until the provider confirms it, and you can follow the status from your activity list.",
  },
  {
    q: "What if an order fails?",
    a: "The money goes back to your wallet automatically. If the provider's answer is unclear, the order shows Processing while we keep asking, and then changes to Delivered or Refunded by itself. After 24 hours without an answer, you get your money back.",
  },
  {
    q: "Where do I find a token or exam pin again?",
    a: "Open your activity and choose the order. Meter tokens and exam pins are saved on the receipt and can be copied.",
  },
  {
    q: "Can I schedule a top-up?",
    a: "Yes. You can set recurring purchases, for example a data bundle every Friday. A schedule can fail if your balance, the plan or the provider is unavailable when it runs.",
  },
  {
    q: "What happens when I sign in with Google?",
    a: (
      <>
        Google sign-in is optional. We request only the <span className="font-code">openid</span>,{" "}
        <span className="font-code">email</span> and <span className="font-code">profile</span> scopes,
        and link your Google identity to an account secured by your verified phone number. We never
        access Gmail, Drive or contacts. See the{" "}
        <Link href="/privacy" className="font-semibold text-brand underline">
          Privacy Policy
        </Link>
        .
      </>
    ),
  },
];

export function Faq({ className }: { className?: string }) {
  return (
    <section id="faq" className={className}>
      <div className="grid gap-y-0 lg:grid-cols-12 lg:gap-x-gutter">
        <div className="lg:col-span-4">
          <div data-reveal="up" className="px-3 pb-7 lg:sticky lg:top-28 lg:px-5 lg:pb-0">
            <h2 className={H2}>Good to know</h2>
            <ButtonLink href="/support" variant="soft" className="mt-6 bg-well-2!">
              Ask us something else
            </ButtonLink>
          </div>
        </div>
        <div className="space-y-gutter lg:col-span-8">
          {FAQS.map((item, i) => (
            <details
              key={item.q}
              data-reveal="up"
              className="smooth-details surface group px-5 lg:px-7"
              open={i === 0}
            >
              <summary className="flex min-h-18 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-bold tracking-[-0.02em] lg:text-xl [&::-webkit-details-marker]:hidden">
                {item.q}
                <span
                  aria-hidden
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-well transition group-open:rotate-180 group-open:bg-forest group-open:text-white"
                >
                  <Icon name="chevron-down" size={18} />
                </span>
              </summary>
              <p className="max-w-2xl pb-6 text-base leading-relaxed text-ink/72">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** One lit tile, the whole of it a link. */
export function ClosingCta({ className }: { className?: string }) {
  return (
    <section className={className}>
      <Link
        href={siteHref("/signup")}
        data-reveal="up"
        className={cn(
          "amber-card group flex min-h-72 flex-col justify-between gap-10 p-5 py-7 transition-colors hover:bg-brand-hover lg:min-h-[30rem] lg:p-12",
          BIG
        )}
      >
        <span className="flex justify-end">
          <span className="grid h-14 w-14 place-items-center rounded-[18px] bg-ink [color:var(--brand)] transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1 lg:h-20 lg:w-20 lg:rounded-[26px]">
            <Icon name="arrow-up-right" size={32} strokeWidth={2.2} />
          </span>
        </span>
        <span>
          <span className="display block max-w-[10em] text-[clamp(2.75rem,8.4vw,7.5rem)] leading-[0.96]">
            Put your bills in one place
          </span>
          <span className="mt-4 block text-lg font-semibold lg:text-xl">Create your account. It is free.</span>
        </span>
      </Link>
    </section>
  );
}
