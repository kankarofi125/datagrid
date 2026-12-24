/** Prices an admin has typed but not saved, and the sums behind "Adjust prices". */
import { parseStrictAmount, toKoboInt } from "@/lib/money";
import {
  reviewPrice,
  type Price,
  type PriceIssue,
  type PriceItem,
  type ServiceCode,
} from "@/lib/pricing/rules";

export type Draft = {
  /** As typed. */
  customer: string;
  /** As typed. Empty: same as customers. */
  reseller: string;
  /** The saved price when typing began, to notice when someone else changes it. */
  from: Price;
};

/** By item id. */
export type Drafts = Record<string, Draft>;

/** A price as it stands in a field: "280", "279.50", or "" for "same as customers". */
export function asTyped(price: number | null): string {
  if (price === null) return "";
  return Number.isInteger(price) ? String(price) : price.toFixed(2);
}

export function newDraft(item: PriceItem, next: Price = item): Draft {
  return {
    customer: asTyped(next.customer),
    reseller: asTyped(next.reseller),
    from: { customer: item.customer, reseller: item.reseller },
  };
}

/** Null when a field does not hold a price. */
export function readDraft(draft: Draft): Price | null {
  const customer = parseStrictAmount(draft.customer);
  if (customer === null) return null;
  if (!draft.reseller.trim()) return { customer, reseller: null };
  const reseller = parseStrictAmount(draft.reseller);
  if (reseller === null) return null;
  return { customer, reseller: reseller === customer ? null : reseller };
}

const samePrice = (a: Price, b: Price) => a.customer === b.customer && a.reseller === b.reseller;

export type Change = {
  item: PriceItem;
  /** Null when a field does not hold a price. */
  next: Price | null;
  issue: PriceIssue | null;
  /** Someone else changed the saved price after typing began. */
  moved: boolean;
};

/** The drafts that would change something. Typing the saved price back is not a change. */
export function changesIn(items: PriceItem[], drafts: Drafts): Change[] {
  return items.flatMap((item) => {
    const draft = drafts[item.id];
    if (!draft) return [];
    const next = readDraft(draft);
    if (next && samePrice(next, item)) return [];
    return {
      item,
      next,
      issue: next
        ? reviewPrice(item, next)
        : { level: "stop" as const, message: "Enter each price in naira, for example 280." },
      moved: !samePrice(draft.from, item),
    };
  });
}

/** What is left after the provider is paid. Percent is on top of the provider's price. */
export function profitOn(
  item: PriceItem,
  price: number
): { naira: number; percent: number | null } | null {
  const cost = item.provider.amount;
  if (cost === null) return null;
  const naira = (toKoboInt(price) - toKoboInt(cost)) / 100;
  return { naira, percent: cost > 0 ? (naira / cost) * 100 : null };
}

/** How "Adjust prices" works out one price. */
export type Rule = {
  /** `provider`: what the provider charges. `now`: the saved price. `zero`: a set price. */
  base: "provider" | "now" | "zero";
  /** Added to the base. Negative takes off. */
  add: number;
  unit: "naira" | "percent";
};

export type Adjustment = {
  /** Null: leave as it is. */
  customer: Rule | null;
  /** Null: leave as it is. */
  reseller: Rule | "same" | null;
  /** Round up to a multiple of this many naira. 0: no rounding. */
  roundTo: number;
};

/** Useful steps for each service: airtime is priced per ₦100, so ₦5 would be far too coarse. */
export const ROUNDING: Record<ServiceCode, readonly number[]> = {
  DATA: [0, 1, 5, 10, 50],
  AIRTIME: [0, 0.5, 1],
  CABLE: [0, 1, 5, 10, 50],
  ELECTRICITY: [0, 5, 10, 50],
  EXAM_PIN: [0, 1, 5, 10, 50],
  IDENTITY: [0, 1, 5, 10, 50],
};

/** Null when the rule starts from a provider price that is not known. */
function applyRule(rule: Rule, now: number, item: PriceItem, roundTo: number): number | null {
  const base = rule.base === "zero" ? 0 : rule.base === "now" ? now : item.provider.amount;
  if (base === null) return null;
  const start = toKoboInt(base);
  const added =
    rule.unit === "percent" ? Math.round((start * rule.add) / 100) : toKoboInt(rule.add);
  const step = toKoboInt(roundTo);
  const total = start + added;
  const rounded = step > 0 ? Math.ceil(total / step) * step : total;
  return Math.max(0, rounded) / 100;
}

/**
 * The new price of one item, always worked out from the saved price, so trying other
 * numbers does not pile up. Null: skipped, because the provider's price is not known.
 */
export function adjustPrice(item: PriceItem, how: Adjustment): Price | null {
  const customer = how.customer
    ? applyRule(how.customer, item.customer, item, how.roundTo)
    : item.customer;
  if (customer === null) return null;
  if (how.reseller === "same") return { customer, reseller: null };
  if (how.reseller === null) return { customer, reseller: item.reseller };
  const reseller = applyRule(how.reseller, item.reseller ?? item.customer, item, how.roundTo);
  if (reseller === null) return null;
  return { customer, reseller: reseller === customer ? null : reseller };
}
