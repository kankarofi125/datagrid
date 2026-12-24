/**
 * What the providers charge us. Their price lists are kept in the Setting table, so the
 * last known price and its date stay visible while a provider is down. A price is only
 * ever something a provider told us, never worked out from what we sell at.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AIRTIME_NETWORKS, type ProviderPrice } from "@/lib/pricing/rules";
import { faceValueOf } from "@/lib/receipt-text";
import { readSettingJson } from "@/lib/settings";
import { matchCablePackage, readAlrahuzPrices } from "@/lib/vtu/alrahuz-prices";
import {
  alrahuzSellsBills,
  getRouterDiagnostics,
  testDataRouteQuote,
} from "@/lib/vtu/router-data";

const KEY = "pricing.providers";

type SavedPrices = {
  checkedAt: string | null;
  /** Providers that did not answer the last check. */
  silent: string[];
  /** By item id: "plan:…" and "package:…". */
  items: Record<string, ProviderPrice>;
  /** What the provider's list says about airtime, word for word, by network. */
  airtime: Partial<Record<string, string>>;
};

export const UNKNOWN_PRICE: ProviderPrice = {
  state: "unknown",
  amount: null,
  from: null,
  product: null,
  source: null,
  at: null,
  was: null,
  changedAt: null,
  offers: [],
  note: null,
};

export async function savedProviderPrices(): Promise<SavedPrices> {
  const saved = await readSettingJson<Partial<SavedPrices>>(KEY, {});
  return {
    checkedAt: saved.checkedAt ?? null,
    silent: saved.silent ?? [],
    items: saved.items ?? {},
    airtime: saved.airtime ?? {},
  };
}

/** Carries the last change forward, so a rise is still visible after later checks. */
function follow(before: ProviderPrice | undefined, now: ProviderPrice): ProviderPrice {
  const moved = before?.amount != null && now.amount != null && before.amount !== now.amount;
  return {
    ...now,
    was: moved ? before.amount : (before?.was ?? null),
    changedAt: moved ? now.at : (before?.changedAt ?? null),
  };
}

/** Reads every provider's price list again. A provider that does not answer keeps its old prices. */
export async function refreshProviderPrices(): Promise<void> {
  const [saved, plans, packages, router, bills] = await Promise.all([
    savedProviderPrices(),
    prisma.plan.findMany({ include: { network: { select: { code: true } } } }),
    prisma.billerPackage.findMany({
      where: { biller: { category: { in: ["CABLE", "EXAM"] } } },
      include: { biller: { select: { code: true, category: true } } },
    }),
    getRouterDiagnostics({ refreshData: true }),
    alrahuzSellsBills() ? readAlrahuzPrices(0).catch(() => null) : null,
  ]);
  const now = new Date().toISOString();
  const items: SavedPrices["items"] = {};
  const keep = (id: string) => {
    if (saved.items[id]) items[id] = saved.items[id];
  };
  const record = (id: string, price: Partial<ProviderPrice>) => {
    items[id] = follow(saved.items[id], { ...UNKNOWN_PRICE, source: "list", at: now, ...price });
  };

  const sellers = router.data.filter((provider) => provider.enabled);
  const silent = new Set<string>(
    sellers.filter((p) => p.lastError || p.planCount === 0).map((p) => p.providerId)
  );
  for (const plan of plans) {
    const id = `plan:${plan.id}`;
    const { quote } = await testDataRouteQuote({
      network: plan.network.code,
      sizeMb: plan.sizeMb,
      validityDays: plan.validityDays,
      planType: plan.type,
      planName: plan.name,
    });
    const best = quote?.selected;
    if (best) {
      const readAt = sellers.find((p) => p.providerId === best.providerId)?.fetchedAt;
      const offers = (quote.candidates ?? [])
        .filter((c) => Number.isFinite(c.priceNgn))
        .map((c) => ({ from: c.providerId, amount: c.priceNgn }))
        .sort((a, b) => a.amount - b.amount);
      record(id, {
        state: "price",
        amount: best.priceNgn,
        from: best.providerId,
        // A silent provider's old list still counts, with its own date.
        at: readAt ? new Date(readAt).toISOString() : now,
        offers: offers.length > 1 ? offers : [],
      });
    } else if (sellers.length > 0 && silent.size === 0) {
      record(id, { state: "not_sold" });
    } else {
      keep(id);
    }
  }

  if (alrahuzSellsBills() && !bills) silent.add("alrahuz");
  const othersSellBills = router.bills.some((p) => p.enabled && p.providerId !== "alrahuz");
  for (const pkg of packages) {
    const id = `package:${pkg.id}`;
    const cable = pkg.biller.category === "CABLE";
    if (!bills || (cable ? bills.cable.length : Object.keys(bills.exams).length) === 0) {
      keep(id);
      continue;
    }
    const match = cable ? matchCablePackage(bills.cable, pkg.biller.code, pkg.code) : null;
    const amount = cable ? match?.price : bills.exams[pkg.biller.code];
    if (amount != null) {
      record(id, { state: "price", amount, from: "alrahuz", product: match?.name ?? null });
    } else if (amount === null) {
      record(id, { from: "alrahuz", product: match?.name ?? null, note: "Listed without a price" });
    } else if (othersSellBills) {
      record(id, { note: "Not on Alrahuz's list. Another provider may sell it." });
    } else {
      record(id, { state: "not_sold", from: "alrahuz" });
    }
  }

  const value = JSON.stringify({
    checkedAt: now,
    silent: [...silent],
    items,
    airtime: bills?.airtime ?? saved.airtime,
  } satisfies SavedPrices);
  await prisma.setting.upsert({
    where: { key: KEY },
    update: { value },
    create: { key: KEY, value },
  });
}

/**
 * Airtime, electricity and identity checks have no price list to read, so the last
 * delivered order shows the price. When a provider reports none, the engine saves the
 * amount we sent as the cost; that is not a price, so such orders are passed over.
 */
export async function pricesFromOrders(): Promise<Map<string, ProviderPrice>> {
  const recent = (where: Prisma.TransactionWhereInput, take: number) =>
    prisma.transaction.findMany({
      where: { ...where, status: "DELIVERED", cost: { gt: 0 } },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        service: true,
        amount: true,
        cost: true,
        meta: true,
        providerMeta: true,
        networkCode: true,
        packageCode: true,
        createdAt: true,
        biller: { select: { code: true } },
      },
    });
  const orders = await Promise.all([
    ...AIRTIME_NETWORKS.map((networkCode) => recent({ service: "AIRTIME", networkCode }, 25)),
    recent({ service: "ELECTRICITY" }, 200),
    recent({ service: "IDENTITY" }, 100),
  ]);
  const read = (json: string | null): Record<string, unknown> => {
    try {
      return (json && JSON.parse(json)) || {};
    } catch {
      return {};
    }
  };

  const prices = new Map<string, ProviderPrice>();
  for (const order of orders.flat()) {
    const cost = Number(order.cost);
    const value = faceValueOf(read(order.meta)) ?? Number(order.amount);
    const provider = read(order.providerMeta);
    // Practice orders never reached a provider.
    if (typeof provider.engineProvider !== "string") continue;
    let id: string;
    let amount: number;
    if (order.service === "IDENTITY") {
      if (provider.mode !== "LIVE" || (provider.currency ?? "NGN") !== "NGN") continue;
      id = `identity:${order.packageCode}`;
      amount = cost;
    } else if (cost === value) {
      continue;
    } else if (order.service === "AIRTIME") {
      id = `airtime:${order.networkCode}`;
      amount = Math.round((cost / value) * 10_000) / 100;
    } else {
      id = `electricity:${order.biller?.code}`;
      amount = Math.round((cost - value) * 100) / 100;
    }
    if (prices.has(id)) continue;
    prices.set(id, {
      ...UNKNOWN_PRICE,
      state: "price",
      amount,
      from: provider.engineProvider,
      source: "order",
      at: order.createdAt.toISOString(),
    });
  }
  return prices;
}
