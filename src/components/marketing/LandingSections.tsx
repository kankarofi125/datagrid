import type { ReactNode } from "react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { H2, SectionHead, WRAP } from "@/components/marketing/parts";
import { API_ORIGIN, ROOT_DOMAIN } from "@/lib/domains";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/cn";
import { siteHref } from "@/lib/domains";

const STEPS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "user",
    title: "Create your account",
    body: "Sign up, verify your phone number and set a 4-digit purchase PIN.",
  },
  {
    icon: "wallet",
    title: "Add money",
    body: "Transfer to your dedicated account number or use another funding option in your wallet.",
  },
  {
    icon: "receipt",
    title: "Pay and keep the receipt",
    body: "Check the details, enter your PIN and follow the order until it is delivered.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className={cn(WRAP, "scroll-mt-24 py-16 lg:py-24")}>
      <SectionHead eyebrow="How it works" title="Three steps from sign-up to receipt" />
      <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-0">
        {STEPS.map((step, i) => (
          <li key={step.title} className="relative flex gap-4 md:block md:pr-8">
            {/* Connector to the next step */}
            {i < STEPS.length - 1 && (
              <>
                {/* Two lines: down on phones, across from md up. Each draws its own way. */}
                <span
                  aria-hidden
                  data-reveal="line-y"
                  data-reveal-delay={250 + i * 200}
                  className="absolute left-[27px] top-14 h-[calc(100%-1.5rem)] w-px origin-top bg-line-strong md:hidden"
                />
                <span
                  aria-hidden
                  data-reveal="line-x"
                  data-reveal-delay={250 + i * 200}
                  className="absolute left-14 top-7 hidden h-px w-[calc(100%-3.5rem)] origin-left bg-line-strong md:block"
                />
              </>
            )}
            <div className="relative h-14 w-14 shrink-0">
              <span
                data-reveal="up"
                data-reveal-delay={i * 120}
                className="grid h-14 w-14 place-items-center rounded-card border border-line bg-card text-navy shadow-soft"
              >
                <Icon name={step.icon} size={24} />
              </span>
              <span
                data-reveal="pop"
                data-reveal-delay={400 + i * 120}
                className="num absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-navy text-xs font-bold text-white"
              >
                {i + 1}
              </span>
            </div>
            <div data-reveal="up" data-reveal-delay={80 + i * 120} className="md:mt-6">
              <h3 className="text-lg font-semibold text-navy">{step.title}</h3>
              <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-ink/72">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function TrailStep({
  icon,
  tone,
  title,
  body,
  tag,
}: {
  icon: IconName;
  tone: string;
  title: string;
  body: string;
  tag: string;
}) {
  return (
    <div className="surface flex h-full gap-4 p-5">
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full", tone)}>
        <Icon name={icon} />
      </span>
      <div>
        <p className="eyebrow">{tag}</p>
        <h3 className="mt-1 text-base font-semibold text-navy">{title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-ink/72">{body}</p>
      </div>
    </div>
  );
}

export function FailureTimeline() {
  return (
    <section id="why" className="scroll-mt-24 border-y border-line bg-well py-16 lg:py-24">
      <div className={WRAP}>
        <SectionHead eyebrow="When things go wrong" title="What happens when a provider fails">
          Networks and billers do not always answer. Your money is tracked from the moment it
          leaves your wallet, and one of three things happens next.
        </SectionHead>

        <ol className="mt-10 grid gap-3 md:grid-cols-2 md:gap-5">
          <li data-reveal="up">
            <TrailStep
              icon="wallet"
              tone="bg-well text-navy"
              tag="Step 1"
              title="Your wallet is debited"
              body="The order is created with its own reference and marked Processing."
            />
          </li>
          <li data-reveal="up">
            <TrailStep
              icon="swap"
              tone="bg-well text-navy"
              tag="Step 2"
              title="We send it to a provider"
              body="If a provider rejects it outright, a backup provider can be tried."
            />
          </li>
        </ol>

        {/* Branch */}
        <div aria-hidden className="relative mx-auto h-8 w-px md:h-12">
          <span data-reveal="line-y" data-reveal-delay="150" className="absolute inset-0 origin-top bg-line-strong" />
          <span
            data-reveal="pop"
            data-reveal-delay="550"
            className="absolute -bottom-1 -left-[3px] h-[7px] w-[7px] rounded-full bg-ink"
          />
        </div>
        <p data-reveal="up" data-reveal-delay="200" className="mt-2 text-center text-sm font-semibold text-navy">Then one of three outcomes</p>

        <ul className="mt-4 grid gap-3 lg:grid-cols-3 lg:gap-5">
          <li data-reveal="up" data-reveal-delay="250">
            <TrailStep
              icon="check-circle"
              tone="bg-success-soft text-success"
              tag="Delivered"
              title="The provider confirms"
              body="The receipt shows Delivered, with any token or PIN saved on it."
            />
          </li>
          <li data-reveal="up" data-reveal-delay="250">
            <TrailStep
              icon="repeat"
              tone="bg-info-soft text-info"
              tag="Refunded"
              title="The order definitely failed"
              body="The amount goes back to your wallet automatically and the receipt says Refunded."
            />
          </li>
          <li data-reveal="up" data-reveal-delay="250">
            <TrailStep
              icon="clock"
              tone="bg-warning-soft text-warning"
              tag="Processing"
              title="No clear answer yet"
              body="We keep asking until we know, and the order changes by itself. After 24 hours without an answer, you get your money back."
            />
          </li>
        </ul>
      </div>
    </section>
  );
}

export function AgentsApi({ enabled }: { enabled: boolean }) {
  const sample = `curl -X POST ${API_ORIGIN}/v1/data \\
  -H "Authorization: Bearer dg_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{
    "phone": "08030000000",
    "planId": "PLAN_ID",
    "pin": "••••",
    "idempotencyKey": "order-001"
  }'`;
  const points = enabled
    ? [
        "Agent pricing once your purchase volume qualifies",
        "Data, airtime and order status over HTTPS",
        "Scoped API keys you can revoke at any time",
      ]
    : [
        "Agent pricing for higher purchase volumes",
        "Data, airtime and order status over HTTPS",
        "Scoped API keys you can revoke",
      ];

  return (
    <section id="agents" className={cn(WRAP, "scroll-mt-24 py-16 lg:py-24")}>
      <div className="bezel">
        <div className="bezel-inner grid gap-8 p-5 sm:p-8 lg:grid-cols-2 lg:items-center lg:gap-12 lg:p-12">
          <div data-reveal="up">
            <div className="flex flex-wrap items-center gap-3">
              <p className="eyebrow-pill">Agents and API</p>
              {!enabled && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold text-warning">
                  <Icon name="clock" size={14} />
                  Coming soon
                </span>
              )}
            </div>
            <h2 className={cn(H2, "mt-4 text-balance")}>Selling to others? Build on {SITE_NAME}</h2>
            <p className="mt-4 text-base leading-relaxed text-ink/72">
              {enabled
                ? "Resellers can buy at agent rates and place orders from their own systems."
                : "Agent pricing and developer API keys are not open yet. This is the shape of the API we are preparing."}
            </p>
            <ul className="mt-6 space-y-3">
              {points.map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm font-medium text-navy">
                  <Icon name="check-circle" size={18} className="mt-px shrink-0 text-success" />
                  {point}
                </li>
              ))}
            </ul>
            <div className="mt-8">
              {enabled ? (
                <ButtonLink href={siteHref("/signup")} variant="secondary" size="lg" pill arrow>
                  Create an account
                </ButtonLink>
              ) : (
                <ButtonLink href="/support" variant="ghost" size="lg" pill arrow>
                  Ask about agent access
                </ButtonLink>
              )}
            </div>
          </div>

          <figure data-reveal="up" data-reveal-delay="120" className="navy-card min-w-0 overflow-hidden">
            <figcaption className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
              <span className="font-code text-xs font-semibold text-white">POST /v1/data</span>
              <span className="text-xs text-steel-light">api.{ROOT_DOMAIN}</span>
            </figcaption>
            <pre
              tabIndex={0}
              aria-label="Example API request"
              className="font-code overflow-x-auto px-4 py-4 text-xs leading-relaxed text-white sm:px-5"
            >
              <code>{sample}</code>
            </pre>
            <div className="border-t border-white/10 px-4 py-3 sm:px-5">
              <p className="eyebrow text-steel-light">Response fields</p>
              <p className="font-code mt-1.5 text-xs leading-relaxed text-success-bright">
                ok · orderRef · status · amount · phone · balance
              </p>
            </div>
          </figure>
        </div>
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

export function Faq() {
  return (
    <section id="faq" className={cn(WRAP, "scroll-mt-24 pb-16 lg:pb-24")}>
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-28">
            <div data-reveal="up">
              <p className="eyebrow-pill">Questions</p>
              <h2 className={cn(H2, "mt-4")}>Good to know before you pay</h2>
              <p className="mt-4 text-base leading-relaxed text-ink/72">
                Something else on your mind? Send us your question or order reference.
              </p>
              <ButtonLink href="/support" variant="ghost" pill className="mt-5">
                Contact support
              </ButtonLink>
            </div>
          </div>
        </div>
        <div data-reveal="up" className="surface divide-y divide-line lg:col-span-8">
          {FAQS.map((item, i) => (
            <details key={item.q} className="smooth-details group px-5 sm:px-7" open={i === 0}>
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-base font-semibold text-navy [&::-webkit-details-marker]:hidden">
                {item.q}
                <span
                  aria-hidden
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-well transition group-open:rotate-180 group-open:bg-navy group-open:text-white"
                >
                  <Icon name="chevron-down" size={16} />
                </span>
              </summary>
              <p className="max-w-2xl pb-5 text-sm leading-relaxed text-ink/72 sm:text-[15px]">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ClosingCta() {
  return (
    <section className={cn(WRAP, "pb-16 lg:pb-24")}>
      <div data-reveal="up" className="bezel">
        <div className="bezel-inner steel-panel flex flex-col items-center px-5 py-12 text-center sm:py-16">
          <h2 className={cn(H2, "max-w-xl text-balance")}>Put your everyday bills in one place</h2>
          <p className="mt-4 max-w-md text-base leading-relaxed text-ink/72">
            Create an account, add money when you are ready and keep a receipt for everything you pay.
          </p>
          <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <ButtonLink href={siteHref("/signup")} size="lg" pill arrow>
              Create free account
            </ButtonLink>
            <ButtonLink href={siteHref("/login")} size="lg" variant="ghost" pill>
              Log in
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}
