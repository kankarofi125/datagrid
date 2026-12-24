import Link from "next/link";
import { MarketingPage } from "@/components/marketing/MarketingChrome";
import { H1, H2, SectionHead } from "@/components/marketing/parts";
import { OrderDemo } from "@/components/marketing/OrderDemo";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { siteHref } from "@/lib/domains";
import { SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/cn";

const BIG = "rounded-[26px] lg:rounded-[34px]";

const PILLARS: { title: string; body: string; look: string }[] = [
  {
    title: "Every naira is written down",
    body: "Funding, debits and refunds are each recorded against your wallet. Purchases carry a unique key so a retry is not meant to charge you twice.",
    look: "surface lg:col-span-7",
  },
  {
    title: "A backup when a provider says no",
    body: "If one provider rejects an order outright, another can be tried. A definite failure returns the money to your wallet.",
    look: "moss-panel lg:col-span-5",
  },
  {
    title: "Your PIN stays yours",
    body: "Phone and email are verified, purchase PINs are stored hashed, and you can turn on email two-factor sign-in.",
    look: "moss-panel lg:col-span-5",
  },
  {
    title: "Receipts you can go back to",
    body: "Each order keeps its reference and status history. Tokens and exam pins stay on the receipt, ready to copy, download or share.",
    look: "surface lg:col-span-7",
  },
];

export function AboutClient() {
  return (
    <MarketingPage>
      <section className="bento lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
        <div className={cn("surface flex min-h-[24rem] flex-col justify-end gap-5 p-5 lg:min-h-[36rem] lg:p-10", BIG)}>
          <h1 className={cn(H1, "rise")}>Know where your money is</h1>
          <p className="rise max-w-2xl text-[17px] leading-relaxed text-ink/72 lg:text-xl">
            {SITE_NAME} is a Nigerian app for data, airtime, electricity, cable TV, exam pins and identity slips. You
            pay from a wallet, and each order leaves a trail you can read.
          </p>
        </div>
        <div className={cn("forest-card flex min-h-64 flex-col p-5 lg:p-10", BIG)}>
          <OrderDemo stacked />
        </div>
      </section>

      <section className="pt-24 lg:pt-36">
        <SectionHead title="The parts you do not see" />
        <ul className="bento lg:grid-cols-12">
          {PILLARS.map((pillar) => (
            <li
              key={pillar.title}
              data-reveal="up"
              className={cn("flex min-h-56 flex-col justify-between gap-8 p-5 lg:min-h-80 lg:p-8", pillar.look, BIG)}
            >
              <h3 className="display max-w-[11em] text-[1.75rem] lg:text-[2.75rem]">{pillar.title}</h3>
              <p className="max-w-lg text-base leading-relaxed text-ink/80">{pillar.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="bento pt-gutter lg:grid-cols-12">
        <div data-reveal="up" className={cn("forest-card flex flex-col justify-between gap-8 p-5 lg:col-span-7 lg:p-8", BIG)}>
          <div>
            <h2 className={cn(H2, "lg:text-[2.75rem]")}>The small print, in plain words</h2>
            <p className="mt-3 max-w-md text-base leading-relaxed text-ink/72">
              What we collect, how refunds work and what Google sign-in can see.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/privacy" variant="inverse" size="lg">
              Privacy Policy
            </ButtonLink>
            <ButtonLink href="/terms" variant="inverse-ghost" size="lg">
              Terms of Service
            </ButtonLink>
          </div>
        </div>
        <Link
          href={siteHref("/signup")}
          data-reveal="up"
          className={cn(
            "amber-card group flex min-h-56 flex-col justify-between p-5 transition-colors hover:bg-brand-hover lg:col-span-5 lg:min-h-80 lg:p-8",
            BIG
          )}
        >
          <span className="flex justify-end">
            <span className="grid h-14 w-14 place-items-center rounded-[18px] bg-ink [color:var(--brand)] transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1">
              <Icon name="arrow-up-right" size={26} strokeWidth={2.2} />
            </span>
          </span>
          <span className="display text-[2.25rem] lg:text-[3.25rem]">Create free account</span>
        </Link>
      </section>
    </MarketingPage>
  );
}
