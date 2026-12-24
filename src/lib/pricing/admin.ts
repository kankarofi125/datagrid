/** What the admin price page shows, and how it saves. */
import { Prisma } from "@prisma/client";
import { writeAudit } from "@/lib/audit";
import { CacheTags, invalidate } from "@/lib/cache";
import { prisma } from "@/lib/db";
import {
  getIdentityCatalog,
  IDENTITY_SETTING_KEY,
  mergeIdentityCatalog,
  type IdentityCatalogOverride,
} from "@/lib/identity/catalog";
import { formatNaira, parseStrictAmount } from "@/lib/money";
import { NETWORK_LABELS } from "@/lib/phone";
import {
  pricesFromOrders,
  savedProviderPrices,
  UNKNOWN_PRICE,
} from "@/lib/pricing/providers";
import { PRICING_RULES_KEY, readPricingRules } from "@/lib/pricing/quote";
import {
  AIRTIME_NETWORKS,
  parseRules,
  reviewPrice,
  SERVICE_NAMES,
  SERVICES,
  type Price,
  type PriceItem,
  type PricingPage,
  type PricingRules,
} from "@/lib/pricing/rules";
import { anyProviderConnected } from "@/lib/vtu/router-data";

type Actor = { userId: string; ip: string | null };

export type PriceChange = Price & {
  id: string;
  /** The price on the admin's screen. A save is refused if it is no longer the price. */
  was: Price;
};

/** Equal prices are shown as "same as customers", so the two keep moving together. */
function resellerOf(customer: number, reseller: unknown): number | null {
  const n = Number(reseller ?? 0);
  return n > 0 && n !== customer ? n : null;
}

export async function pricingPage(role: string): Promise<PricingPage> {
  const [networks, billers, identity, rules, listed, ordered] = await Promise.all([
    prisma.network.findMany({
      orderBy: { sortOrder: "asc" },
      include: { plans: { orderBy: [{ sortOrder: "asc" }, { retailPrice: "asc" }] } },
    }),
    prisma.biller.findMany({
      where: { category: { in: ["CABLE", "ELECTRICITY", "EXAM"] } },
      orderBy: { name: "asc" },
      include: { packages: { orderBy: [{ sortOrder: "asc" }, { amount: "asc" }] } },
    }),
    getIdentityCatalog(),
    readPricingRules(),
    savedProviderPrices(),
    pricesFromOrders(),
  ]);

  const groups: PricingPage["groups"] = [];
  const items: PriceItem[] = [];
  const add = (item: Omit<PriceItem, "provider" | "group" | "detail"> & Partial<PriceItem>) =>
    items.push({
      group: null,
      detail: null,
      provider: listed.items[item.id] ?? ordered.get(item.id) ?? UNKNOWN_PRICE,
      ...item,
    });

  for (const network of networks) {
    const group = `network:${network.code}`;
    groups.push({ id: group, service: "DATA", name: network.name, on: network.isActive });
    for (const plan of network.plans) {
      const customer = Number(plan.retailPrice);
      add({
        id: `plan:${plan.id}`,
        service: "DATA",
        group,
        name: plan.name,
        detail: plan.validityDays === 1 ? "1 day" : `${plan.validityDays} days`,
        on: plan.isActive,
        customer,
        reseller: resellerOf(customer, plan.resellerPrice),
      });
    }
  }
  for (const network of AIRTIME_NETWORKS) {
    const id = `airtime:${network}`;
    const said = listed.airtime[network];
    add({
      id,
      service: "AIRTIME",
      name: NETWORK_LABELS[network],
      ...rules.airtime[network],
      ...(!ordered.has(id) && said
        ? { provider: { ...UNKNOWN_PRICE, from: "alrahuz", note: `Its list says: ${said}` } }
        : null),
    });
  }
  for (const biller of billers) {
    if (biller.category === "ELECTRICITY") {
      add({
        id: `electricity:${biller.code}`,
        service: "ELECTRICITY",
        name: biller.name,
        on: biller.isActive,
        ...(rules.electricity[biller.code] ?? { customer: 0, reseller: null }),
      });
      continue;
    }
    const cable = biller.category === "CABLE";
    const group = cable ? `biller:${biller.code}` : null;
    if (group) groups.push({ id: group, service: "CABLE", name: biller.name, on: biller.isActive });
    for (const pkg of biller.packages) {
      const customer = Number(pkg.amount);
      add({
        id: `package:${pkg.id}`,
        service: cable ? "CABLE" : "EXAM_PIN",
        group,
        name: cable ? pkg.name : biller.name,
        detail: cable ? null : pkg.name,
        on: pkg.isActive && (cable || biller.isActive),
        customer,
        reseller: resellerOf(customer, pkg.resellerPrice),
      });
    }
  }
  for (const service of identity) {
    add({
      id: `identity:${service.code}`,
      service: "IDENTITY",
      name: service.name,
      on: service.isActive,
      customer: service.retailPrice,
      reseller: resellerOf(service.retailPrice, service.resellerPrice),
    });
  }

  return {
    canEditPrices: role === "SUPER_ADMIN",
    services: rules.services,
    groups,
    items,
    prices: {
      connected: anyProviderConnected(),
      checkedAt: listed.checkedAt,
      silent: listed.silent,
    },
  };
}

/** "MTN 1GB SME", "MTN airtime": for the history of who changed what. */
function fullName(page: PricingPage, item: PriceItem): string {
  const group = page.groups.find((g) => g.id === item.group)?.name;
  if (group) return `${group} ${item.name}`;
  if (item.service === "AIRTIME") return `${item.name} airtime`;
  if (item.service === "ELECTRICITY") return `${item.name} service charge`;
  return item.name;
}

function parsePrice(raw: unknown): Price | null {
  const price = (raw ?? {}) as Partial<Record<keyof Price, unknown>>;
  const customer = parseStrictAmount(price.customer, { min: 0 });
  const reseller = price.reseller == null ? null : parseStrictAmount(price.reseller, { min: 0 });
  if (customer === null || (price.reseller != null && reseller === null)) return null;
  return { customer, reseller };
}

/** The changes in a save request, or null when it is not one. */
export function parseChanges(raw: unknown): PriceChange[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 500) return null;
  const changes: PriceChange[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    const id = typeof row?.id === "string" ? row.id : "";
    const next = parsePrice(row);
    const was = parsePrice(row?.was);
    if (!id || seen.has(id) || !next || !was) return null;
    seen.add(id);
    // A reseller price equal to the customer price means "same as customers".
    const reseller = next.reseller === next.customer ? null : next.reseller;
    changes.push({ id, customer: next.customer, reseller, was });
  }
  return changes;
}

class PriceMoved extends Error {}

const samePrice = (a: Price, b: Price) => a.customer === b.customer && a.reseller === b.reseller;

/** Rewrites one JSON setting while holding its row, so two admins cannot undo each other. */
async function editSetting(
  db: Prisma.TransactionClient,
  key: string,
  edit: (saved: string) => unknown
) {
  await db.setting.createMany({ data: [{ key, value: "{}" }], skipDuplicates: true });
  const [row] = await db.$queryRaw<
    { value: string }[]
  >`SELECT "value" FROM "Setting" WHERE "key" = ${key} FOR UPDATE`;
  await db.setting.update({ where: { key }, data: { value: JSON.stringify(edit(row.value)) } });
}

const editRules = (db: Prisma.TransactionClient, edit: (rules: PricingRules) => void) =>
  editSetting(db, PRICING_RULES_KEY, (saved) => {
    const rules = parseRules(saved);
    edit(rules);
    return rules;
  });

const editIdentity = (
  db: Prisma.TransactionClient,
  edit: (services: ReturnType<typeof mergeIdentityCatalog>) => void
) =>
  editSetting(db, IDENTITY_SETTING_KEY, (saved) => {
    const services = mergeIdentityCatalog(JSON.parse(saved) as IdentityCatalogOverride);
    edit(services);
    return Object.fromEntries(
      services.map((s) => [
        s.code,
        { retailPrice: s.retailPrice, resellerPrice: s.resellerPrice, isActive: s.isActive },
      ])
    );
  });

const split = (id: string): [kind: string, ref: string] => {
  const at = id.indexOf(":");
  return [id.slice(0, at), id.slice(at + 1)];
};

/** Writes the new prices, or throws `PriceMoved` when one is no longer what the admin saw. */
async function writePrices(db: Prisma.TransactionClient, changes: PriceChange[]) {
  const expect = (still: boolean) => {
    if (!still) throw new PriceMoved();
  };
  const of = (kind: string) =>
    changes.flatMap((change) => {
      const [own, ref] = split(change.id);
      return own === kind ? [{ ...change, ref }] : [];
    });

  for (const { ref, was, customer, reseller } of of("plan")) {
    const { count } = await db.plan.updateMany({
      where: {
        id: ref,
        retailPrice: was.customer,
        // Zero is how a missing reseller price is stored on a plan.
        resellerPrice: was.reseller ?? { in: [was.customer, 0] },
      },
      data: { retailPrice: customer, resellerPrice: reseller ?? customer },
    });
    expect(count === 1);
  }
  for (const { ref, was, customer, reseller } of of("package")) {
    const { count } = await db.billerPackage.updateMany({
      where: {
        id: ref,
        amount: was.customer,
        ...(was.reseller === null
          ? { OR: [{ resellerPrice: null }, { resellerPrice: was.customer }] }
          : { resellerPrice: was.reseller }),
      },
      data: { amount: customer, resellerPrice: reseller },
    });
    expect(count === 1);
  }

  const airtime = of("airtime");
  const electricity = of("electricity");
  if (airtime.length + electricity.length > 0) {
    await editRules(db, (rules) => {
      for (const { ref, was, customer, reseller } of airtime) {
        const rule = rules.airtime[ref as keyof PricingRules["airtime"]];
        expect(samePrice(rule, was));
        Object.assign(rule, { customer, reseller });
      }
      for (const { ref, was, customer, reseller } of electricity) {
        expect(samePrice(rules.electricity[ref] ?? { customer: 0, reseller: null }, was));
        rules.electricity[ref] = { customer, reseller };
      }
    });
  }
  const identity = of("identity");
  if (identity.length > 0) {
    await editIdentity(db, (services) => {
      for (const { ref, was, customer, reseller } of identity) {
        const service = services.find((s) => s.code === ref);
        expect(
          service !== undefined &&
            samePrice(
              {
                customer: service.retailPrice,
                reseller: resellerOf(service.retailPrice, service.resellerPrice),
              },
              was
            )
        );
        Object.assign(service!, { retailPrice: customer, resellerPrice: reseller ?? customer });
      }
    });
  }
}

export type SaveResult =
  | { ok: true }
  | {
      ok: false;
      status: number;
      error: string;
      code?: "STALE" | "CONFIRM";
      issues?: { id: string; message: string }[];
    };

const STALE: SaveResult = {
  ok: false,
  status: 409,
  code: "STALE",
  error: "Some of these prices were changed by someone else. Nothing was saved. Check them and save again.",
};

/** All the changes, or none of them. */
export async function savePrices(
  page: PricingPage,
  changes: PriceChange[],
  confirmed: boolean,
  actor: Actor
): Promise<SaveResult> {
  const items = new Map(page.items.map((item) => [item.id, item]));
  const pairs = changes.map((change) => ({ change, item: items.get(change.id) }));
  if (!pairs.every((pair): pair is { change: PriceChange; item: PriceItem } => !!pair.item)) {
    return STALE;
  }
  if (!pairs.every(({ change, item }) => samePrice(change.was, item))) return STALE;

  const issues = pairs.flatMap(({ change, item }) => {
    const issue = reviewPrice(item, change);
    return issue ? [{ id: item.id, ...issue }] : [];
  });
  const listed = (level: "stop" | "confirm") =>
    issues.filter((i) => i.level === level).map(({ id, message }) => ({ id, message }));
  if (listed("stop").length > 0) {
    return {
      ok: false,
      status: 422,
      error: "Nothing was saved. Fix the prices marked in red.",
      issues: listed("stop"),
    };
  }
  if (issues.length > 0 && !confirmed) {
    return {
      ok: false,
      status: 409,
      code: "CONFIRM",
      error: "Check these prices before saving.",
      issues: listed("confirm"),
    };
  }

  try {
    await prisma.$transaction((db) => writePrices(db, changes), { timeout: 20_000 });
  } catch (error) {
    if (error instanceof PriceMoved) return STALE;
    throw error;
  }

  const words = ({ customer, reseller }: Price) =>
    `${formatNaira(customer)}, resellers ${reseller === null ? "the same" : formatNaira(reseller)}`;
  await writeAudit({
    actorId: actor.userId,
    ip: actor.ip,
    action: "PRICES_CHANGE",
    entityType: "Pricing",
    entityId: pairs.length === 1 ? fullName(page, pairs[0]!.item) : `${pairs.length} prices`,
    before: Object.fromEntries(pairs.map(({ item }) => [fullName(page, item), words(item)])),
    after: Object.fromEntries(pairs.map(({ item, change }) => [fullName(page, item), words(change)])),
  });
  await clearPriceCaches();
  return { ok: true };
}

/** Puts a service, network, company or single item on or off sale. False when there is no such thing. */
export async function setOnSale(
  page: PricingPage,
  id: string,
  on: boolean,
  actor: Actor
): Promise<boolean> {
  const [kind, ref] = split(id);
  const service = kind === "service" ? SERVICES.find((s) => s === ref) : undefined;
  const group = page.groups.find((g) => g.id === id);
  const item = page.items.find((i) => i.id === id);
  if (!service && !group && !item) return false;

  await prisma.$transaction(async (db) => {
    if (service) {
      await editRules(db, (rules) => {
        rules.services[service] = on;
      });
    } else if (kind === "airtime") {
      await editRules(db, (rules) => {
        rules.airtime[ref as keyof PricingRules["airtime"]].on = on;
      });
    } else if (kind === "identity") {
      await editIdentity(db, (services) => {
        const found = services.find((s) => s.code === ref);
        if (found) found.isActive = on;
      });
    } else if (kind === "network") {
      await db.network.update({ where: { code: ref }, data: { isActive: on } });
    } else if (kind === "biller" || kind === "electricity") {
      await db.biller.update({ where: { code: ref }, data: { isActive: on } });
    } else if (kind === "plan") {
      await db.plan.update({ where: { id: ref }, data: { isActive: on } });
    } else {
      await db.billerPackage.update({
        where: { id: ref },
        data: {
          isActive: on,
          // An exam body has one package and no switch of its own.
          ...(on && item?.service === "EXAM_PIN" ? { biller: { update: { isActive: true } } } : null),
        },
      });
    }
  });

  await writeAudit({
    actorId: actor.userId,
    ip: actor.ip,
    action: on ? "SALE_ON" : "SALE_OFF",
    entityType: "Pricing",
    entityId: service
      ? `All ${SERVICE_NAMES[service].toLowerCase()}`
      : group
        ? `${group.name} ${group.service === "DATA" ? "data" : "packages"}`
        : fullName(page, item!),
    before: { onSale: !on },
    after: { onSale: on },
  });
  await clearPriceCaches();
  return true;
}

function clearPriceCaches() {
  return invalidate([CacheTags.catalog, CacheTags.admin, CacheTags.settings], true);
}
