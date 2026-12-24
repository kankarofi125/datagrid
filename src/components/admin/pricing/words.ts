/** The wording of the price page. No money arithmetic here. */
import {
  itemProblem,
  type PriceItem,
  type PricingPage,
  type ServiceCode,
} from "@/lib/pricing/rules";

/** What one item of each service is called: [one, many]. */
export const ITEM_NOUN: Record<ServiceCode, readonly [string, string]> = {
  DATA: ["plan", "plans"],
  AIRTIME: ["network", "networks"],
  CABLE: ["package", "packages"],
  ELECTRICITY: ["company", "companies"],
  EXAM_PIN: ["exam pin", "exam pins"],
  IDENTITY: ["check", "checks"],
};

export const count = (n: number, [one, many]: readonly [string, string]) =>
  `${n} ${n === 1 ? one : many}`;

export const NETWORK_DOT: Record<string, string> = {
  "network:MTN": "bg-mtn",
  "network:AIRTEL": "bg-airtel",
  "network:GLO": "bg-glo",
  "network:NINEMOBILE": "bg-ninemobile",
};

/** "MTN 1GB SME", "MTN airtime": enough to tell an item apart outside its list. */
export function fullName(page: PricingPage, item: PriceItem): string {
  const group = page.groups.find((g) => g.id === item.group)?.name;
  if (group) return `${group} ${item.name}`;
  if (item.service === "AIRTIME") return `${item.name} airtime`;
  if (item.service === "ELECTRICITY") return `${item.name} service charge`;
  return item.name;
}

/** Off by its own switch or its group's. The service switch is shown separately. */
export function isOff(page: PricingPage, item: PriceItem): boolean {
  return !item.on || page.groups.some((g) => g.id === item.group && !g.on);
}

export function needsAttention(page: PricingPage, item: PriceItem): boolean {
  return !isOff(page, item) && itemProblem(item) !== null;
}

const lagos = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", ...options });
const DAY = lagos({ day: "numeric", month: "short" });
const TIME = lagos({ hour: "2-digit", minute: "2-digit" });

export const day = (iso: string) => DAY.format(new Date(iso));
export const dayAndTime = (iso: string) => `${day(iso)}, ${TIME.format(new Date(iso))}`;

export function checkedText(checkedAt: string | null, now: number): string {
  if (!checkedAt) return "Not checked yet";
  return day(checkedAt) === DAY.format(now)
    ? `Checked today, ${TIME.format(new Date(checkedAt))}`
    : `Checked ${dayAndTime(checkedAt)}`;
}
