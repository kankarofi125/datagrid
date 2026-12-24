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
import type { HeroPlan } from "@/components/marketing/HeroPrice";
import { CARRIERS, SectionHead, WRAP } from "@/components/marketing/parts";
import { ServicesBento } from "@/components/marketing/ServicesBento";
import { prisma } from "@/lib/db";
import type { NetworkCode } from "@/lib/phone";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { isAgentApiEnabled } from "@/lib/features";
import { readPricingRules } from "@/lib/pricing/quote";
import { createPublicMetadata, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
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

type LandingPlan = {
  id: string;
  type: string;
  sizeMb: number;
  validityDays: number;
  retailPrice: number;
  networkCode: NetworkCode;
};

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
            take: 200,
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

/** The month-long plan nearest to 1 GB, for each network that sells one. */
function heroPlans(plans: LandingPlan[]): HeroPlan[] {
  const far = (plan: LandingPlan) => (plan.validityDays >= 28 ? 0 : 1e6) + Math.abs(plan.sizeMb - 1024);
  return CARRIERS.flatMap(({ code }) => {
    const [best] = plans
      .filter((plan) => plan.networkCode === code)
      .sort((a, b) => far(a) - far(b) || a.retailPrice - b.retailPrice);
    return best
      ? [{ id: best.id, sizeMb: best.sizeMb, validityDays: best.validityDays, retailPrice: best.retailPrice, networkCode: code }]
      : [];
  });
}

export default async function LandingPage() {
  const [data, supportPhone] = await Promise.all([getLandingData(), getSupportWhatsApp()]);

  // Real catalogue prices for the pictures: month-long MTN SME plans, or another
  // network's plans while those are off.
  const monthly = (data.plans ?? []).filter((p) => p.validityDays >= 30);
  const mtnSme = monthly.filter((p) => p.networkCode === "MTN" && p.type === "SME");
  const samplePlans = (
    mtnSme.length ? mtnSme : monthly.filter((p) => p.networkCode === monthly[0].networkCode)
  ).slice(0, 3);
  const gap = "scroll-mt-24 pt-24 lg:pt-36";

  return (
    <>
      <MarketingHeader />

      <main id="main" className={WRAP}>
        <HeroScene plans={heroPlans(data.plans ?? [])} />
        <NetworkStatusBoard networks={data.networks} className="mt-gutter" />

        <section id="services" className={gap}>
          <SectionHead title="What you can pay for" />
          <ServicesBento plans={samplePlans} />
        </section>

        <section id="rates" className={gap}>
          <SectionHead title="The price you see is the price you pay">
            Straight from our catalogue, the same as at checkout.
          </SectionHead>
          <RateBoard compact />
        </section>

        <HowItWorks className={gap} />
        <FailureTimeline className={gap} />
        <AgentsApi enabled={isAgentApiEnabled()} className={gap} />
        <Faq className={gap} />
        <ClosingCta className={gap} />
      </main>

      <MarketingFooter />
      <WhatsAppFab phone={supportPhone} hideOnMobile />
    </>
  );
}
