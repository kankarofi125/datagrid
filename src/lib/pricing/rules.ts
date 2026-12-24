/**
 * What DataGrid sells and the sums behind its prices. Safe in the browser: the pay
 * button, the order and the admin page must all arrive at the same kobo.
 */
import { formatPrice, toKoboInt } from "@/lib/money";
import type { NetworkCode } from "@/lib/phone";

export const SERVICE_NAMES = {
  DATA: "Data",
  AIRTIME: "Airtime",
  CABLE: "Cable TV",
  ELECTRICITY: "Electricity",
  EXAM_PIN: "Exam pins",
  IDENTITY: "Identity checks",
} as const;

export type ServiceCode = keyof typeof SERVICE_NAMES;
export const SERVICES = Object.keys(SERVICE_NAMES) as ServiceCode[];

export const AIRTIME_NETWORKS: readonly NetworkCode[] = ["MTN", "AIRTEL", "GLO", "NINEMOBILE"];

export type Price = {
  customer: number;
  /** Null: resellers pay what customers pay. */
  reseller: number | null;
};

/**
 * What a price means differs by service: naira for the item, except airtime
 * (naira paid for ₦100 of airtime) and electricity (naira added to each payment).
 */
export const PRICE_LIMITS: Record<ServiceCode, { min: number; max: number }> = {
  DATA: { min: 1, max: 1_000_000 },
  AIRTIME: { min: 90, max: 110 },
  CABLE: { min: 50, max: 500_000 },
  ELECTRICITY: { min: 0, max: 1_000 },
  EXAM_PIN: { min: 50, max: 100_000 },
  IDENTITY: { min: 50, max: 100_000 },
};

export type PricingRules = {
  services: Record<ServiceCode, boolean>;
  airtime: Record<NetworkCode, Price & { on: boolean }>;
  /** Service charge by DisCo code. No entry: no charge. */
  electricity: Record<string, Price>;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function readPrice(service: ServiceCode, raw: unknown, fallback: Price): Price {
  if (!isObject(raw)) return fallback;
  const { min, max } = PRICE_LIMITS[service];
  const valid = (n: unknown): n is number =>
    typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
  const customer = valid(raw.customer) ? raw.customer : fallback.customer;
  const reseller = valid(raw.reseller) ? Math.min(raw.reseller, customer) : null;
  return { customer, reseller };
}

/** The saved rules. Anything missing or damaged falls back to "on sale, at face value". */
export function parseRules(value: string | null | undefined): PricingRules {
  let raw: unknown = null;
  try {
    raw = value ? JSON.parse(value) : null;
  } catch {
    raw = null;
  }
  const saved = isObject(raw) ? raw : {};
  const services = isObject(saved.services) ? saved.services : {};
  const airtime = isObject(saved.airtime) ? saved.airtime : {};
  const electricity = isObject(saved.electricity) ? saved.electricity : {};

  return {
    services: Object.fromEntries(
      SERVICES.map((service) => [service, services[service] !== false])
    ) as PricingRules["services"],
    airtime: Object.fromEntries(
      AIRTIME_NETWORKS.map((network) => {
        const row = airtime[network];
        return [
          network,
          {
            ...readPrice("AIRTIME", row, { customer: 100, reseller: null }),
            on: !(isObject(row) && row.on === false),
          },
        ];
      })
    ) as PricingRules["airtime"],
    electricity: Object.fromEntries(
      Object.entries(electricity).map(([disco, row]) => [
        disco,
        readPrice("ELECTRICITY", row, { customer: 0, reseller: null }),
      ])
    ),
  };
}

export function priceFor(price: Price, reseller: boolean): number {
  return reseller && price.reseller !== null ? price.reseller : price.customer;
}

/** What `value` naira of airtime costs when ₦100 of it costs `rate`. */
export function airtimeCharge(value: number, rate: number): number {
  return Math.round((toKoboInt(value) * toKoboInt(rate)) / 10_000) / 100;
}

export function electricityCharge(value: number, serviceCharge: number): number {
  return (toKoboInt(value) + toKoboInt(serviceCharge)) / 100;
}

/** Prices and switches for one signed-in customer: `GET /api/prices`. */
export type PriceList = {
  /** False: the service is switched off. */
  services: Record<ServiceCode, boolean>;
  networks: {
    code: NetworkCode;
    name: string;
    data: boolean;
    airtime: boolean;
    /** Naira this customer pays for ₦100 of airtime. */
    airtimeRate: number;
  }[];
  /** Only plans that can be bought now. */
  plans: {
    id: string;
    name: string;
    type: string;
    sizeMb: number;
    validityDays: number;
    price: number;
    networkCode: NetworkCode;
  }[];
  /** Only billers and packages that can be bought now. */
  billers: {
    code: string;
    name: string;
    category: "ELECTRICITY" | "CABLE" | "EXAM";
    validateType: string | null;
    /** Naira added to each payment. Only electricity has one. */
    serviceCharge: number;
    packages: { code: string; name: string; price: number; validityDays: number | null }[];
  }[];
};

export type ProviderPrice = {
  /** "price": known. "not_sold": the provider does not offer it now. "unknown": not seen yet. */
  state: "price" | "not_sold" | "unknown";
  /** In the unit of the item's own price (see PRICE_LIMITS). */
  amount: number | null;
  /** Provider id, for `wholesalerLabel()`. */
  from: string | null;
  /** The provider's own name for the item, where it was matched by name. */
  product: string | null;
  /** Read from the provider's price list, or from the last order it delivered. */
  source: "list" | "order" | null;
  at: string | null;
  /** The price before it last changed. */
  was: number | null;
  changedAt: string | null;
  /** Every provider that sells it, cheapest first, when there is more than one. */
  offers: { from: string; amount: number }[];
  /** Something the provider said that is not a price we can use as is. */
  note: string | null;
};

export type PriceItem = Price & {
  /** For saving and switching: "plan:…", "package:…", "identity:…", "airtime:MTN", "electricity:…". */
  id: string;
  service: ServiceCode;
  /** Id of the group it is listed under, or null. */
  group: string | null;
  name: string;
  detail: string | null;
  on: boolean;
  provider: ProviderPrice;
};

/** `GET /api/admin/pricing` */
export type PricingPage = {
  canEditPrices: boolean;
  services: Record<ServiceCode, boolean>;
  /** Networks for data ("network:MTN") and cable companies ("biller:…"), each with its own switch. */
  groups: { id: string; service: ServiceCode; name: string; on: boolean }[];
  items: PriceItem[];
  prices: {
    /** False: no provider key is set up, so nothing can be read. */
    connected: boolean;
    checkedAt: string | null;
    /** Providers that did not answer the last check. Their earlier prices stay listed. */
    silent: string[];
  };
};

/** A provider price read within a day is trusted enough to refuse a selling price below it. */
const TRUSTED_MS = 24 * 60 * 60 * 1000;

/** Orders for these check the provider's price first and are refused rather than sold at a loss. */
const LOSS_GUARDED: readonly ServiceCode[] = ["DATA", "CABLE", "EXAM_PIN"];

export type PriceIssue = {
  /** "stop" cannot be saved; "confirm" can, once the admin says so. */
  level: "stop" | "confirm";
  message: string;
};

/** What is wrong with a new price, if anything. The page and the server both ask this. */
export function reviewPrice(item: PriceItem, next: Price): PriceIssue | null {
  const { service, provider } = item;
  const { min, max } = PRICE_LIMITS[service];
  const reseller = next.reseller ?? next.customer;
  const lowest = Math.min(next.customer, reseller);
  const stop = (message: string): PriceIssue => ({ level: "stop", message });
  const confirm = (message: string): PriceIssue => ({ level: "confirm", message });

  if (!(lowest >= min && Math.max(next.customer, reseller) <= max)) {
    const range = `${formatPrice(min)} to ${formatPrice(max)}`;
    if (service === "AIRTIME") return stop(`₦100 of airtime can sell for ${range}.`);
    if (service === "ELECTRICITY") return stop(`The service charge can be ${range}.`);
    return stop(`The price can be ${range}.`);
  }
  if (reseller > next.customer) return stop("Resellers cannot pay more than customers.");

  const cost = provider.amount;
  if (service === "ELECTRICITY") {
    return cost !== null && cost > lowest
      ? confirm(
          `The provider added ${formatPrice(cost)} to the last payment. This charge does not cover it.`
        )
      : null;
  }
  if (cost !== null && lowest < cost) {
    const what = next.customer < cost ? "This is" : "The reseller price is";
    const trusted = provider.at !== null && Date.now() - Date.parse(provider.at) < TRUSTED_MS;
    if (!trusted) {
      return confirm(`${what} below ${formatPrice(cost)}, the last provider price we saw.`);
    }
    return stop(
      `${what} below the provider's price of ${formatPrice(cost)}. ${
        LOSS_GUARDED.includes(service) ? "Orders would fail." : "You would lose money on every sale."
      }`
    );
  }
  if (service === "AIRTIME" && cost === null && lowest < 100) {
    return confirm(
      "Below ₦100 while the provider's price is not known. If the provider gives no discount, you lose money on every sale."
    );
  }

  const jumped = (now: number, before: number) =>
    before > 0 && (now > before * 1.5 || now < before * 0.5);
  if (jumped(next.customer, item.customer)) {
    return confirm(`From ${formatPrice(item.customer)} to ${formatPrice(next.customer)} for customers.`);
  }
  const resellerBefore = item.reseller ?? item.customer;
  if (jumped(reseller, resellerBefore)) {
    return confirm(`From ${formatPrice(resellerBefore)} to ${formatPrice(reseller)} for resellers.`);
  }
  return null;
}

/** Why something on sale needs the admin: customers cannot get it, or it sells at a loss. */
export function itemProblem(item: PriceItem): string | null {
  if (!item.on) return null;
  const { state, amount } = item.provider;
  if (state === "not_sold") return "The provider does not sell this now, so orders fail.";
  if (amount === null) return null;
  const forCustomers = item.customer < amount;
  if (!forCustomers && (item.reseller ?? item.customer) >= amount) return null;
  if (item.service === "ELECTRICITY") return "The charge does not cover what the provider adds.";
  const who = forCustomers ? "" : " for resellers";
  return LOSS_GUARDED.includes(item.service)
    ? `Below the provider's price${who}, so orders fail.`
    : `Sells at a loss${who}.`;
}
