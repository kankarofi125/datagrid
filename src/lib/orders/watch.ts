import type { Transaction } from "@prisma/client";
import { afterResponse } from "@/lib/after-response";
import { prisma } from "@/lib/db";
import { faceValueOf, ORDER_ENDED } from "@/lib/receipt-text";
import { getRedis } from "@/lib/redis";
import {
  alrahuzRef,
  findInList,
  idsFor,
  type Asked,
  type Listed,
  type OrderAnswer,
} from "@/lib/vtu/order-answer";
import { askAbout, providersFor, readOrderList, recallOrder } from "@/lib/vtu/router-data";
import { decide, isFromBefore, LIMIT, SETTLES_ITSELF_FROM, type CheckState } from "./decide";
import { finishOrder } from "./finish";
import { deliverOrder, isOpen, needsCode, openOrder, OPEN, ORDER_SERVICES, refundOrder } from "./settle";

/**
 * Orders whose outcome was not known when the purchase ended. The provider is asked how
 * each one went, and the order is delivered or refunded on the answer, without anyone
 * having to look at it. All of this runs after replies have been sent.
 */
const SECOND = 1000;
const MINUTE = 60 * SECOND;
/** A purchase that has saved nothing for this long was cut off. */
const CUT_OFF = 10 * MINUTE;
/** Orders made closer together than this can have reached a provider in another order. */
const WELL_APART = 2 * MINUTE;
const AT_ONCE = 5;
/** A provider that gives no answer this many times in a row is left alone for a while. */
const SILENT = 3;

type OrderMeta = {
  engineProvider?: string;
  planCode?: string;
  costNgn?: number;
  /** Every provider the order was offered to. */
  attempts?: { providerId: string; status: string; providerRef?: string }[];
  check?: CheckState;
};

function parse<T extends object>(json: string | null): Partial<T> {
  try {
    return (json && JSON.parse(json)) || {};
  } catch {
    return {};
  }
}
const metaOf = (order: { providerMeta: string | null }) => parse<OrderMeta>(order.providerMeta);

type Waiting = Pick<Transaction, "status" | "service" | "createdAt" | "providerMeta">;

/** When an order can next be asked about. */
function dueAt(order: Waiting): number {
  const next = metaOf(order).check?.nextAt;
  if (next) return new Date(next).getTime();
  const running = order.status === "PENDING" || !order.providerMeta;
  return order.createdAt.getTime() + (running ? CUT_OFF : 0);
}

const recipientOf = (order: Pick<Transaction, "phone" | "meterNumber" | "smartCardNumber">) =>
  order.phone ?? order.meterNumber ?? order.smartCardNumber;

function askedOf(order: Transaction, meta: OrderMeta): Asked {
  const byValue = order.service === "AIRTIME" || order.service === "ELECTRICITY";
  return {
    service: order.service,
    recipient: recipientOf(order),
    ref: order.providerRef ?? "",
    key: order.idempotencyKey,
    plan: meta.planCode,
    value: byValue ? faceValueOf(parse(order.meta)) ?? Number(order.amount) : undefined,
  };
}

/** Our other orders that a provider's list can be compared with. */
async function ordersAround(order: Transaction, provider: string, listed: string[]) {
  const select = {
    status: true,
    createdAt: true,
    providerRef: true,
    providerMeta: true,
    phone: true,
    meterNumber: true,
    smartCardNumber: true,
  } as const;
  const made = order.createdAt.getTime();
  const near = (createdAt: { lt: Date } | { gt: Date }, direction: "asc" | "desc") =>
    prisma.transaction.findMany({
      where: { service: order.service, providerRef: { not: null }, createdAt },
      orderBy: { createdAt: direction },
      take: 20,
      select,
    });
  const [earlier, later, owners] = await Promise.all([
    near({ lt: new Date(made - WELL_APART) }, "desc"),
    near({ gt: new Date(made + WELL_APART) }, "asc"),
    prisma.transaction.findMany({
      where: { providerRef: { in: listed }, id: { not: order.id } },
      select,
    }),
  ]);
  const sentThere = (row: { providerMeta: string | null }) => metaOf(row).engineProvider === provider;
  const before = earlier.find(sentThere);
  const after = later.find(sentThere);

  const sameNumber = before
    ? await prisma.transaction.findMany({
        where: {
          id: { not: order.id },
          service: order.service,
          phone: order.phone,
          meterNumber: order.meterNumber,
          smartCardNumber: order.smartCardNumber,
          createdAt: { gt: before.createdAt },
          status: { not: "PENDING" },
        },
        select,
      })
    : [];
  // A list can also show what was turned down, under the id that came with the refusal.
  const turnedDown = sameNumber
    .flatMap((row) => metaOf(row).attempts ?? [])
    .filter((attempt) => attempt.providerId === provider && attempt.status === "failed")
    .flatMap((attempt) => attempt.providerRef ?? []);
  // One without an id that was turned down at once, or never arrived, is not in the list.
  const rivals = sameNumber.filter((row) => {
    if (row.providerRef) return false;
    const { engineProvider: to, check } = metaOf(row);
    const canBeListed = isOpen(row) || row.status === "DELIVERED" || (check && check.last !== "not_found");
    return canBeListed && (!to || to === provider);
  });
  const earlierRivals = rivals.filter((row) => row.createdAt.getTime() < made).length;
  const listedAs = (row?: (typeof earlier)[number]): Listed | undefined =>
    row && { id: row.providerRef!, recipient: recipientOf(row) };
  return {
    before: listedAs(before),
    after: listedAs(after),
    taken: new Set([...owners.filter(sentThere).map((row) => row.providerRef!), ...turnedDown]),
    rivals: { earlier: earlierRivals, later: rivals.length - earlierRivals },
  };
}

async function lookUp(order: Transaction, provider: string, asked: Asked): Promise<OrderAnswer> {
  const list = await readOrderList(provider, order.service);
  if (!list) return { verdict: "no_answer", said: "no list to look in" };
  // Only now: whatever the list shows can then be matched with every order that was sent.
  return findInList(list, asked, await ordersAround(order, provider, idsFor(list, asked)));
}

async function ask(order: Transaction, provider: string, asked: Asked): Promise<OrderAnswer> {
  if (!asked.ref) return lookUp(order, provider, asked);
  const answer = await askAbout(provider, asked);
  if (answer.verdict !== "no_answer") return answer;
  const listed = await lookUp(order, provider, asked);
  return listed.verdict === "no_answer" ? answer : listed;
}

type Found = { provider?: string; answer: OrderAnswer };

/** For an order that was cut off so early that not even its provider is known. */
async function askEveryone(order: Transaction, asked: Asked): Promise<Found> {
  const found = await Promise.all(
    providersFor(order.service).map(async (provider) => ({ provider, answer: await lookUp(order, provider, asked) }))
  );
  const has = (...verdicts: OrderAnswer["verdict"][]) =>
    found.find(({ answer }) => verdicts.includes(answer.verdict));
  const known = has("delivered") ?? has("working");
  if (known) return known;
  // One provider that cannot tell is enough to keep looking: it can be the one that has it.
  return has("no_answer") ?? has("failed") ?? has("not_found") ?? { answer: { verdict: "no_answer" } };
}

/** An id that came with a notification is only good news, and only for an order it fits. */
async function confirmHint(order: Transaction, hint: string, asked: Asked): Promise<Found | null> {
  const ref = alrahuzRef(order.service, hint);
  const answer = await askAbout("alrahuz", { ...asked, ref });
  if (answer.verdict !== "delivered" || !answer.ours) return null;
  const owner = await prisma.transaction.findFirst({
    where: { providerRef: ref, id: { not: order.id }, providerMeta: { contains: '"alrahuz"' } },
    select: { id: true },
  });
  return owner ? null : { provider: "alrahuz", answer: { ...answer, providerRef: ref } };
}

/** Takes the order for one round of questions, so that no two rounds ask at the same time. */
async function claim(order: Transaction): Promise<boolean> {
  if (dueAt(order) > Date.now()) return false;
  const meta = metaOf(order);
  const check = { ...meta.check, nextAt: new Date(Date.now() + 20 * SECOND).toISOString() };
  const { count } = await prisma.transaction.updateMany({
    where: { ...openOrder(order.id), providerMeta: order.providerMeta },
    data: { providerMeta: JSON.stringify({ ...meta, check }) },
  });
  return count === 1;
}

/**
 * Asks about one order and ends it if the answer allows. Returns the order as it is now,
 * or null if it had already ended.
 */
export async function checkOrder(
  id: string,
  opts: {
    /** Ask now, even if it is not due yet. */
    force?: boolean;
    /** Alrahuz's id for the order, from a notification. */
    hint?: string;
  } = {}
): Promise<Transaction | null> {
  const order = await prisma.transaction.findFirst({ where: openOrder(id) });
  if (!order?.userId) return null;
  const running = order.status === "PENDING" || !order.providerMeta;
  if (running && Date.now() - order.createdAt.getTime() < CUT_OFF) return order;
  // Nobody can be asked how an identity check went, so one from before is left to an admin.
  if (order.status !== "PENDING" && order.service === "IDENTITY" && isFromBefore(order)) return order;
  if (order.status === "PENDING" || order.service === "IDENTITY") {
    return (await refundOrder(order, { reason: ORDER_ENDED.interrupted })).order;
  }
  if (!opts.force && !(await claim(order))) return order;

  const meta = metaOf(order);
  const asked = askedOf(order, meta);
  let found = opts.hint && !order.providerRef ? await confirmHint(order, opts.hint, asked) : null;
  if (!found && meta.engineProvider) {
    const provider = meta.engineProvider;
    found = { provider, answer: await ask(order, provider, asked) };
  }
  if (!found) {
    const memory = await recallOrder(order.service, order.idempotencyKey, Number(order.amount));
    if (typeof memory === "object") {
      return (await finishOrder(order, { ...memory, providerCode: "ROUTER_DATA" })).order;
    }
    found =
      memory === "never_sent"
        ? { answer: { verdict: "not_found", said: "never sent" } }
        : await askEveryone(order, asked);
  }

  const { provider, answer } = found;
  const decision = decide({ createdAt: order.createdAt, needsCode: needsCode(order) }, meta.check, answer);
  const check: CheckState =
    decision.do === "wait"
      ? decision.check
      : { asked: (meta.check?.asked ?? 0) + 1, missing: 0, last: answer.verdict, said: answer.said };
  const known = answer.verdict === "delivered" || answer.verdict === "working" ? provider : undefined;
  const facts = {
    providerRef: order.providerRef ?? answer.providerRef ?? null,
    providerMeta: JSON.stringify({ ...meta, engineProvider: meta.engineProvider ?? known, check }),
  };
  if (decision.do === "deliver") {
    const { order: done } = await deliverOrder(order, {
      ...facts,
      token: order.token ?? answer.token ?? null,
      cost: answer.cost ?? meta.costNgn ?? null,
      note: `Confirmed by ${provider}`,
    });
    return done;
  }
  if (decision.do === "refund") {
    return (await refundOrder(order, { ...facts, reason: ORDER_ENDED[decision.why] })).order;
  }
  const [now] = await prisma.transaction.updateManyAndReturn({ where: openOrder(id), data: facts });
  return now ?? prisma.transaction.findUnique({ where: { id } });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Keeps asking about a fresh order while its buyer is probably still looking at the screen. */
export function followOrder(id: string): void {
  afterResponse(async () => {
    const until = Date.now() + 40 * SECOND;
    let wait = 3 * SECOND;
    while (Date.now() + wait < until) {
      await sleep(wait);
      const order = await checkOrder(id);
      if (!order || !isOpen(order)) return;
      wait = Math.max(SECOND, dueAt(order) - Date.now());
    }
  });
}

export type Round = { checked: number; delivered: number; refunded: number; pending: number };

/** Asks about every waiting order that is due, a few at a time, until the time is up. */
export async function checkWaitingOrders(opts: { budgetMs?: number } = {}): Promise<Round> {
  const stopAt = Date.now() + (opts.budgetMs ?? 20 * SECOND);
  const open = { status: { in: OPEN }, service: { in: ORDER_SERVICES }, userId: { not: null } };
  const select = { id: true, status: true, service: true, createdAt: true, providerMeta: true } as const;
  const [fresh, before] = await Promise.all([
    prisma.transaction.findMany({
      where: { ...open, createdAt: { gte: SETTLES_ITSELF_FROM } },
      orderBy: { createdAt: "asc" },
      take: 500,
      select,
    }),
    // However many there are, each gets its turn: asking about one puts it at the back.
    prisma.transaction.findMany({
      where: {
        ...open,
        createdAt: { lt: SETTLES_ITSELF_FROM },
        NOT: { service: "IDENTITY", status: "PROCESSING" },
      },
      orderBy: { updatedAt: "asc" },
      take: 100,
      select,
    }),
  ]);
  const dueNow = (orders: typeof fresh) =>
    orders.filter((order) => dueAt(order) <= Date.now()).sort((a, b) => dueAt(a) - dueAt(b));
  // Those from before come last, so they only ever get the time that is left over.
  const due = [...dueNow(fresh), ...dueNow(before)];

  const round: Round = { checked: 0, delivered: 0, refunded: 0, pending: 0 };
  const silence = new Map<string, number>();
  const work = async () => {
    for (let next = due.shift(); next && Date.now() < stopAt; next = due.shift()) {
      const provider = metaOf(next).engineProvider ?? "";
      const lastChance = !isFromBefore(next) && Date.now() - next.createdAt.getTime() >= LIMIT;
      if ((silence.get(provider) ?? 0) >= SILENT && !lastChance) continue;
      const order = await checkOrder(next.id).catch((error) => {
        console.error("[orders] check", next.id, error);
        return null;
      });
      if (!order) continue;
      round.checked += 1;
      if (order.status === "DELIVERED") round.delivered += 1;
      else if (order.status === "REFUNDED") round.refunded += 1;
      else if (isOpen(order)) round.pending += 1;
      const silent = metaOf(order).check?.last === "no_answer";
      silence.set(provider, silent ? (silence.get(provider) ?? 0) + 1 : 0);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return round;
}

let lastRound = 0;

/**
 * Hosting runs scheduled jobs too rarely for a waiting customer, so ordinary visits move
 * orders along as well: once a minute across the whole site, after the page has its reply.
 */
export function keepOrdersMoving(): void {
  if (Date.now() - lastRound < MINUTE) return;
  lastRound = Date.now();
  afterResponse(async () => {
    const turn = await getRedis()
      ?.set("orders:round", 1, { nx: true, ex: 55 })
      .catch(() => "OK");
    if (turn !== null) await checkWaitingOrders();
  });
}
