import type { Transaction, TxService, TxStatus } from "@prisma/client";
import { afterResponse } from "@/lib/after-response";
import { CacheKeys, CacheTags, invalidate } from "@/lib/cache";
import {
  awardPurchaseCommission,
  maybeSignupBonus,
  trackVolumeAndMaybePromote,
} from "@/lib/commissions";
import { prisma } from "@/lib/db";
import { serviceLabel } from "@/lib/email/templates/purchase";
import { toKoboInt } from "@/lib/money";
import { adminChannel, publishRealtime, userChannel } from "@/lib/realtime";
import { ORDER_NO_CODE, ORDER_WAITING } from "@/lib/receipt-text";
import { creditWalletInTx, runWalletTransaction, type TxClient } from "@/lib/wallet/service";

/**
 * The only place that ends an order. The purchase itself, a provider's notification and
 * the checks on waiting orders can all arrive with an outcome at the same moment: each
 * has to claim the order by its status first, and only the one that does moves money.
 */
export const OPEN: TxStatus[] = ["PENDING", "PROCESSING"];
/** Wallet top-ups are waiting rows in the same table, and are none of our business. */
export const ORDER_SERVICES: TxService[] = ["DATA", "AIRTIME", "ELECTRICITY", "CABLE", "EXAM_PIN", "IDENTITY"];

export const isOpen = (order: { status: TxStatus }) => OPEN.includes(order.status);
export const openOrder = (id: string) => ({ id, status: { in: OPEN }, service: { in: ORDER_SERVICES } });

export type OrderFacts = Partial<
  Pick<Transaction, "providerId" | "providerRef" | "providerMeta" | "token" | "customerName">
> & { cost?: number | null };

type Outcome = {
  /** False when someone else ended the order first; `order` is then how they left it. */
  settled: boolean;
  order: Transaction;
};

const latest = (id: string) => prisma.transaction.findUniqueOrThrow({ where: { id } });

export function addStep(trail: string, status: TxStatus, note?: string): string {
  let steps: unknown[] = [];
  try {
    const saved = JSON.parse(trail);
    if (Array.isArray(saved)) steps = saved;
  } catch {
    /* start over */
  }
  return JSON.stringify([...steps, { at: new Date().toISOString(), status, note }]);
}

type BoughtMeta = { planName?: string; packageName?: string; faceValue?: number; meterType?: string };

function boughtMeta(order: Pick<Transaction, "meta">): BoughtMeta {
  try {
    return (order.meta && JSON.parse(order.meta)) || {};
  } catch {
    return {};
  }
}

/** Prepaid meters and exams are no use without their token or pin, and this one has none yet. */
export const needsCode = (order: Pick<Transaction, "service" | "token" | "meta">) =>
  !order.token &&
  (order.service === "EXAM_PIN" ||
    (order.service === "ELECTRICITY" && boughtMeta(order).meterType === "prepaid"));

/** What was bought and for whom, in the words of a notice. */
function describe(order: Transaction) {
  const meta = boughtMeta(order);
  const label = serviceLabel(order.service);
  const recipient = order.phone || order.meterNumber || order.smartCardNumber;
  const planName = meta.planName ?? meta.packageName;
  const line = `${planName ?? label}${recipient ? ` for ${recipient}` : ""} · ${order.orderRef}`;
  return { label, recipient, planName, line, faceValue: meta.faceValue };
}

/** Everything about an ended order that the customer does not have to wait for. */
async function finishLater(jobs: [name: string, run: () => Promise<unknown>][]) {
  const run = async () => {
    for (const [name, job] of jobs) {
      await job().catch((error) => console.error(`[orders] ${name}`, error));
    }
  };
  if (!afterResponse(run)) await run();
}

async function notify(order: Transaction, title: string, body: string) {
  await prisma.notification
    .create({ data: { userId: order.userId, transactionId: order.id, channel: "IN_APP", title, body } })
    .catch((error) => console.error("[orders] notice", error));
}

async function refresh(userId: string) {
  await Promise.all([
    invalidate([
      CacheKeys.wallet(userId),
      CacheKeys.notifications(userId),
      ...[7, 14, 30].map((days) => CacheKeys.analytics(days)),
    ]),
    invalidate([CacheTags.wallet(userId), CacheTags.analytics, CacheTags.admin], true),
  ]).catch(() => {});
}

async function announce(type: "tx:delivered" | "tx:refunded", order: Transaction) {
  const { orderRef, service } = order;
  await publishRealtime(userChannel(order.userId!), type, { orderRef, service, amount: Number(order.amount) });
  await publishRealtime(adminChannel(), type, { orderRef, service });
}

export async function deliverOrder(
  order: Transaction,
  { note, ...facts }: OrderFacts & { note?: string },
  opts: { notice?: boolean } = {}
): Promise<Outcome> {
  const noCode = needsCode({ ...order, token: facts.token ?? order.token });
  const [done] = await prisma.transaction.updateManyAndReturn({
    where: openOrder(order.id),
    data: {
      ...facts,
      status: "DELIVERED",
      deliveredAt: new Date(),
      failureReason: null,
      statusTrail: addStep(order.statusTrail, "DELIVERED", noCode ? ORDER_NO_CODE : note),
    },
  });
  if (!done) return { settled: false, order: await latest(order.id) };

  const userId = done.userId;
  if (userId) {
    const { label, recipient, planName, line, faceValue } = describe(done);
    const amount = Number(done.amount);
    if (opts.notice !== false) {
      const code = done.service === "EXAM_PIN" ? "exam pin" : "electricity token";
      if (noCode) await notify(done, `Your ${code} has not arrived`, `${ORDER_NO_CODE} ${line}`);
      else await notify(done, `${label} delivered`, line);
    }
    await refresh(userId);
    await finishLater([
      ["live update", () => announce("tx:delivered", done)],
      ["volume", () => trackVolumeAndMaybePromote({ userId, amount })],
      [
        "commission",
        () =>
          awardPurchaseCommission({
            buyerId: userId,
            amount,
            transactionId: done.id,
            cost: done.cost != null ? Number(done.cost) : null,
          }),
      ],
      ["sign-up bonus", () => maybeSignupBonus({ userId, transactionId: done.id })],
      [
        "email",
        async () => {
          const { emailPurchaseDelivered } = await import("@/lib/email/notify");
          await emailPurchaseDelivered({
            userId,
            amount,
            orderRef: done.orderRef,
            service: done.service,
            phone: recipient,
            planName,
            networkCode: done.networkCode,
            token: done.token,
            noCode,
            customerName: done.customerName,
            faceValue,
          });
        },
      ],
    ]);
  }
  return { settled: true, order: done };
}

/** Keeps an order open, with what is needed to ask about it, until its outcome is known. */
export async function holdOrder(order: Transaction, facts: OrderFacts): Promise<Outcome> {
  const [held] = await prisma.transaction.updateManyAndReturn({
    where: openOrder(order.id),
    data: {
      ...facts,
      status: "PROCESSING",
      failureReason: null,
      statusTrail: addStep(order.statusTrail, "PROCESSING", ORDER_WAITING),
    },
  });
  return { settled: false, order: held ?? (await latest(order.id)) };
}

/** What this order took from the customer's wallet, and what of it has not come back. */
async function paidFor(db: TxClient, order: Transaction) {
  const entries = await db.walletLedger.findMany({
    where: { transactionId: order.id, wallet: { userId: order.userId!, kind: "MAIN" } },
    select: { direction: true, amount: true },
  });
  const sum = (direction: string) =>
    entries
      .filter((entry) => entry.direction === direction)
      .reduce((total, entry) => total + toKoboInt(Number(entry.amount)), 0);
  const taken = sum("DEBIT");
  return { taken: taken / 100, owed: (taken - sum("CREDIT")) / 100 };
}

export async function refundOrder(
  order: Transaction,
  { reason, ...facts }: OrderFacts & { reason: string },
  opts: { notice?: boolean } = {}
): Promise<Outcome & { balance: number | null }> {
  const userId = order.userId;
  const result =
    userId &&
    (await runWalletTransaction(
      async (db) => {
        const [claimed] = await db.transaction.updateManyAndReturn({
          where: openOrder(order.id),
          data: { ...facts, status: "REFUNDED", failureReason: reason },
        });
        if (!claimed) return null;
        const { taken, owed } = await paidFor(db, claimed);
        const failed = addStep(order.statusTrail, "FAILED", reason);
        const save = (data: { status?: TxStatus; statusTrail: string }) =>
          db.transaction.update({ where: { id: order.id }, data });
        if (taken === 0) {
          return { order: await save({ status: "FAILED", statusTrail: failed }), balance: null, owed: 0 };
        }
        if (owed <= 0) return { order: await save({ statusTrail: failed }), balance: null, owed: 0 };
        const balance = await creditWalletInTx(db, {
          userId,
          amount: owed,
          transactionId: order.id,
          memo: `Refund ${order.orderRef}`,
        });
        const statusTrail = addStep(failed, "REFUNDED", `Auto-refund · balance ₦${balance}`);
        return { order: await save({ statusTrail }), balance, owed };
      },
      [userId]
    ));
  if (!result) return { settled: false, order: await latest(order.id), balance: null };

  const { order: done, balance, owed } = result;
  if (owed > 0 && opts.notice !== false) {
    const { label, line } = describe(done);
    await notify(done, `${label} refunded`, `₦${owed.toLocaleString("en-NG")} is back in your wallet. ${line}`);
  }
  await refresh(userId);
  await finishLater([
    ["live update", () => announce("tx:refunded", done)],
    ...(owed > 0 && opts.notice !== false
      ? ([
          [
            "email",
            async () => {
              const { emailOrderRefunded } = await import("@/lib/email/notify");
              const { recipient, planName } = describe(done);
              await emailOrderRefunded({
                userId,
                amount: owed,
                orderRef: done.orderRef,
                service: done.service,
                recipient,
                planName,
                reason,
                balance,
              });
            },
          ],
        ] as [string, () => Promise<unknown>][])
      : []),
  ]);
  return { settled: true, order: done, balance };
}
