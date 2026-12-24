import { WhatsAppFab } from "@/components/layout/WhatsAppFab";
import { NetworkStatusBoard } from "@/components/landing/NetworkStatusBoard";
import { RateBoard } from "@/components/landing/RateBoard";
import { HeroScene } from "@/components/marketing/HeroScene";
import {
  AgentsApi,
  ClosingCta,
  FailureTimeline,
  Faq,
  HowItWorks,
} from "@/components/marketing/LandingSections";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";
import { LEAD, SectionHead, WRAP } from "@/components/marketing/parts";
import { ServicesBento } from "@/components/marketing/ServicesBento";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { prisma } from "@/lib/db";
import type { NetworkCode } from "@/lib/phone";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { isAgentApiEnabled } from "@/lib/features";
import { readPricingRules } from "@/lib/pricing/quote";
import { createPublicMetadata, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/cn";
import { siteHref } from "@/lib/domains";
import { getSupportWhatsApp } from "@/lib/support";

export const dynamic = "force-dynamic";
export const metadata = createPublicMetadata({
  title: `${SITE_NAME} — Buy data, airtime & pay bills in Nigeria`,
  description: SITE_DESCRIPTION,
  path: "/",
  keywords: [
    "buy data Nigeria",
    "buy airtime Nigeria",
    "pay electricity bill Nigeria",
    "pay DStv online",
    "VTU platform Nigeria",
  ],
});

async function getLandingData() {
  try {
    return await cached(
      CacheKeys.landing(),
      async () => {
        const { services, airtime } = await readPricingRules();
        const [allNetworks, plans] = await Promise.all([
          prisma.network.findMany({ orderBy: { sortOrder: "asc" } }),
          prisma.plan.findMany({
            where: { isActive: true, network: { isActive: true } },
            include: { network: true },
            orderBy: { sortOrder: "asc" },
            take: 24,
          }),
        ]);
        const networks = allNetworks.filter(
          (n) =>
            (services.DATA && n.isActive) ||
            (services.AIRTIME && airtime[n.code as NetworkCode]?.on)
        );
        return {
          networks: networks.map((n) => ({
            code: n.code as NetworkCode,
            name: n.name,
            status: n.status,
            uptimePct: Number(n.uptimePct),
          })),
          plans: (services.DATA ? plans : []).map((p) => ({
            id: p.id,
            name: p.name,
            type: p.type,
            sizeMb: p.sizeMb,
            validityDays: p.validityDays,
            retailPrice: Number(p.retailPrice),
            networkCode: p.network.code as NetworkCode,
          })),
        };
      },
      { ttl: CacheTTL.catalog, staleTtl: 3600, tags: [CacheTags.catalog] }
    );
  } catch {
    return { networks: undefined, plans: undefined };
  }
}

export default async function LandingPage() {
  const [data, supportPhone] = await Promise.all([getLandingData(), getSupportWhatsApp()]);

  // Real catalogue prices for the illustrations: month-long MTN SME plans, or another
  // network's plans while those are off.
  const monthly = (data.plans ?? []).filter((p) => p.validityDays >= 30);
  const mtnSme = monthly.filter((p) => p.networkCode === "MTN" && p.type === "SME");
  const samplePlans = (
    mtnSme.length ? mtnSme : monthly.filter((p) => p.networkCode === monthly[0].networkCode)
  ).slice(0, 3);

  return (
    <>
      <MarketingHeader />

      <main id="main">
        {/* Hero */}
        <section className={cn(WRAP, "motion-lg pb-10 pt-10 sm:pt-14 lg:pb-12 lg:pt-16")}>
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-10 xl:gap-16">
            <div className="rise-group min-w-0">
              <p className="eyebrow-pill">Wallet payments for Nigeria</p>
              <h1 className="mt-6 text-[clamp(2.25rem,4.7vw,4rem)] font-bold leading-[1.06] tracking-[-0.03em] text-forest">
                Daily bills, paid <span className="block text-brand">without the wait.</span>
              </h1>
              <p className={cn(LEAD, "mt-6 max-w-lg")}>
                Buy data and airtime, pay for electricity and cable TV, and get exam pins from one
                wallet. Every order has a status you can follow and a receipt you can keep.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <ButtonLink href={siteHref("/signup")} size="lg" arrow>
                  Create free account
                </ButtonLink>
                <ButtonLink href="/rates" size="lg" variant="ghost">
                  See data prices
                </ButtonLink>
              </div>
              <ul className="mt-8 flex flex-col gap-2 border-t border-line pt-6 text-[13px] font-medium text-forest sm:flex-row sm:flex-wrap sm:gap-x-4">
                {["PIN protected", "Receipt for every order", "Refunds if orders fail"].map(
                  (item) => (
                    <li key={item} className="flex items-center gap-2">
                      <Icon name="check-circle" size={18} className="text-success" />
                      {item}
                    </li>
                  )
                )}
              </ul>
            </div>

            <div id="buy" className="min-w-0 scroll-mt-24">
              <HeroScene plan={samplePlans[0]} />
            </div>
          </div>

          <NetworkStatusBoard networks={data.networks} className="mt-10 lg:mt-14" />
        </section>

        {/* Services */}
        <section id="services" className={cn(WRAP, "scroll-mt-24 py-12 lg:py-20")}>
          <SectionHead eyebrow="Services" title="What you can pay for">
            One wallet and one activity list, whether it is a data bundle or a meter token.
          </SectionHead>
          <div className="mt-10">
            <ServicesBento plans={samplePlans} />
          </div>
        </section>

        {/* Rates */}
        <section id="rates" className={cn(WRAP, "scroll-mt-24 py-12 lg:py-20")}>
          <SectionHead
            eyebrow="Current prices"
            title="Data prices from our catalogue"
            action={
              <ButtonLink href="/rates" variant="ghost" arrow>
                Compare all plans
              </ButtonLink>
            }
          >
            These are the retail prices you see at checkout.
          </SectionHead>
          <div data-reveal="up" className="mt-10">
            <RateBoard compact />
          </div>
        </section>

        <HowItWorks />
        <FailureTimeline />
        <AgentsApi enabled={isAgentApiEnabled()} />
        <Faq />
        <ClosingCta />
      </main>

      <MarketingFooter />
      <WhatsAppFab phone={supportPhone} hideOnMobile />
    </>
  );
}
