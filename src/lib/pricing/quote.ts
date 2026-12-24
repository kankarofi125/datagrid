/** Works out what an order costs, or why it cannot be sold. Every purchase goes through here. */
import { isAgentRole } from "@/lib/commissions";
import { prisma } from "@/lib/db";
import { formatPrice, toKoboInt } from "@/lib/money";
import { NETWORK_LABELS, type NetworkCode } from "@/lib/phone";
import {
  AIRTIME_NETWORKS,
  airtimeCharge,
  electricityCharge,
  parseRules,
  priceFor,
  type PricingRules,
  type ServiceCode,
} from "@/lib/pricing/rules";

export const PRICING_RULES_KEY = "pricing.rules";

/** Read from the database every time: an order must never use a remembered price or switch. */
export async function readPricingRules(): Promise<PricingRules> {
  const row = await prisma.setting.findUnique({ where: { key: PRICING_RULES_KEY } });
  return parseRules(row?.value);
}

export type Refusal = {
  ok: false;
  error: string;
  status: number;
  code: string;
  /** What it costs now, when the price was the problem. */
  amount?: number;
};

export type Quote = {
  ok: true;
  /** What leaves the wallet. */
  charge: number;
  /** Airtime or electricity delivered, when that is not what was charged. */
  faceValue?: number;
};

const OFF: Record<ServiceCode, string> = {
  DATA: "Data is not available right now.",
  AIRTIME: "Airtime is not available right now.",
  CABLE: "Cable TV is not available right now.",
  ELECTRICITY: "Electricity payments are not available right now.",
  EXAM_PIN: "Exam pins are not available right now.",
  IDENTITY: "Identity checks are not available right now.",
};

export function offSale(error: string): Refusal {
  return { ok: false, error, status: 409, code: "OFF_SALE" };
}

export function serviceOff(rules: PricingRules, service: ServiceCode): Refusal | null {
  return rules.services[service] ? null : offSale(OFF[service]);
}

/** Null when the network is not one we sell airtime for. */
export function airtimeNetwork(code: string | null | undefined): NetworkCode | null {
  const name = (code || "").trim().toUpperCase();
  const known = name === "9MOBILE" || name === "ETISALAT" ? "NINEMOBILE" : name;
  return AIRTIME_NETWORKS.find((network) => network === known) ?? null;
}

export function quoteAirtime(
  rules: PricingRules,
  order: { networkCode: string | null | undefined; value: number; role: string }
): Quote | Refusal {
  const off = serviceOff(rules, "AIRTIME");
  if (off) return off;
  const network = airtimeNetwork(order.networkCode);
  if (!network) {
    return { ok: false, error: "Select a valid network", status: 400, code: "NETWORK" };
  }
  const rule = rules.airtime[network];
  if (!rule.on) return offSale(`${NETWORK_LABELS[network]} airtime is not available right now.`);
  const charge = airtimeCharge(order.value, priceFor(rule, isAgentRole(order.role)));
  return { ok: true, charge, ...(charge === order.value ? null : { faceValue: order.value }) };
}

export function quoteElectricity(
  rules: PricingRules,
  order: { discoCode: string; value: number; role: string }
): Quote | Refusal {
  const off = serviceOff(rules, "ELECTRICITY");
  if (off) return off;
  const fee = rules.electricity[order.discoCode];
  const charge = electricityCharge(
    order.value,
    fee ? priceFor(fee, isAgentRole(order.role)) : 0
  );
  return { ok: true, charge, ...(charge === order.value ? null : { faceValue: order.value }) };
}

/** A plan with its network, as the database has it now. */
export function quotePlan(
  rules: PricingRules,
  plan: {
    isActive: boolean;
    retailPrice: unknown;
    resellerPrice: unknown;
    network: { name: string; isActive: boolean };
  },
  role: string
): Quote | Refusal {
  const off = serviceOff(rules, "DATA");
  if (off) return off;
  if (!plan.network.isActive) {
    return offSale(`${plan.network.name} data is not available right now.`);
  }
  if (!plan.isActive) return offSale("This data plan is not available right now.");
  const charge = rolePrice(plan.retailPrice, plan.resellerPrice, role);
  if (!(charge >= 1)) {
    return { ok: false, error: "Invalid plan price", status: 500, code: "PRICE" };
  }
  return { ok: true, charge };
}

/** What this role pays for a plan or package. No reseller price means the customer price. */
export function rolePrice(customer: unknown, reseller: unknown, role: string): number {
  const forResellers = Number(reseller ?? 0);
  return isAgentRole(role) && forResellers > 0 ? forResellers : Number(customer);
}

/**
 * The customer agreed to the price on their screen. Refuses an order that has become
 * dearer since; a lower price simply goes through.
 */
export function priceRose(charge: number, agreed: number | undefined): Refusal | null {
  if (agreed === undefined || !Number.isFinite(agreed)) return null;
  if (toKoboInt(charge) <= toKoboInt(agreed)) return null;
  return {
    ok: false,
    error: `The price is now ${formatPrice(charge)}. Check it and pay again.`,
    status: 409,
    code: "PRICE_CHANGED",
    amount: charge,
  };
}

/** `expectedAmount` from a request body. Missing for older pages, schedules and the API. */
export function agreedAmount(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}
