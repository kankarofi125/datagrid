import type { BillerCategory } from "@prisma/client";
import { isAgentRole } from "@/lib/commissions";
import { prisma } from "@/lib/db";
import type { NetworkCode } from "@/lib/phone";
import { readPricingRules, rolePrice } from "@/lib/pricing/quote";
import { priceFor, type PriceList, type ServiceCode } from "@/lib/pricing/rules";

const BILLER_SERVICE = {
  ELECTRICITY: "ELECTRICITY",
  CABLE: "CABLE",
  EXAM: "EXAM_PIN",
} as const satisfies Partial<Record<BillerCategory, ServiceCode>>;

/** Everything on sale now, at this role's prices. Read fresh, the same way an order is. */
export async function priceList(role: string): Promise<PriceList> {
  const rules = await readPricingRules();
  const { services } = rules;
  const categories = (Object.keys(BILLER_SERVICE) as (keyof typeof BILLER_SERVICE)[]).filter(
    (category) => services[BILLER_SERVICE[category]]
  );
  const [networks, billers] = await Promise.all([
    prisma.network.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        plans: {
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { retailPrice: "asc" }],
        },
      },
    }),
    prisma.biller.findMany({
      where: { isActive: true, category: { in: categories } },
      orderBy: { name: "asc" },
      include: { packages: { where: { isActive: true }, orderBy: { sortOrder: "asc" } } },
    }),
  ]);
  const agent = isAgentRole(role);

  return {
    services,
    networks: networks.map((network) => {
      const code = network.code as NetworkCode;
      const airtime = rules.airtime[code];
      return {
        code,
        name: network.name,
        data: services.DATA && network.isActive,
        airtime: services.AIRTIME && airtime.on,
        airtimeRate: priceFor(airtime, agent),
      };
    }),
    plans: networks
      .filter((network) => services.DATA && network.isActive)
      .flatMap((network) =>
        network.plans.map((plan) => ({
          id: plan.id,
          name: plan.name,
          type: plan.type,
          sizeMb: plan.sizeMb,
          validityDays: plan.validityDays,
          price: rolePrice(plan.retailPrice, plan.resellerPrice, role),
          networkCode: network.code as NetworkCode,
        }))
      ),
    billers: billers
      .filter((biller) => biller.category === "ELECTRICITY" || biller.packages.length > 0)
      .map((biller) => {
        const fee = rules.electricity[biller.code];
        return {
          code: biller.code,
          name: biller.name,
          category: biller.category as PriceList["billers"][number]["category"],
          validateType: biller.validateType,
          serviceCharge: biller.category === "ELECTRICITY" && fee ? priceFor(fee, agent) : 0,
          packages: biller.packages.map((pkg) => ({
            code: pkg.code,
            name: pkg.name,
            price: rolePrice(pkg.amount, pkg.resellerPrice, role),
            validityDays: pkg.validityDays,
          })),
        };
      }),
  };
}
