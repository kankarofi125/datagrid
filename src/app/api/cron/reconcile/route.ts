import { NextResponse } from "next/server";
import { authorizeCron } from "@/lib/cron-auth";
import { prisma } from "@/lib/db";
import { requeryVtuOrder } from "@/lib/vtu/router-data";
import { creditWalletInTx, runWalletTransaction } from "@/lib/wallet/service";
import {
  awardPurchaseCommission,
  maybeSignupBonus,
  trackVolumeAndMaybePromote,
} from "@/lib/commissions";
import { CacheTags, invalidate } from "@/lib/cache";

export const dynamic = "force-dynamic";

/**
 * Reconcile ambiguous / still-PROCESSING VTU orders older than 2 minutes
 * by requerying the upstream provider via getStatus().
 *
 * - Confirmed "success" → mark DELIVERED, track volume & commissions
 * - Confirmed "failed"  → atomically transition PROCESSING → REFUNDED & credit wallet
 * - "pending"/"unknown" → leave in PROCESSING for next tick
 */
export async function GET(req: Request) {
  const denied = authorizeCron(req);
  if (denied) return denied;

  const cutoff = new Date(Date.now() - 2 * 60 * 1000);
  const stuck = await prisma.transaction.findMany({
    where: {
      status: "PROCESSING",
      service: { in: ["AIRTIME", "DATA", "ELECTRICITY", "CABLE", "EXAM_PIN"] },
      createdAt: { lte: cutoff },
      providerRef: { not: null },
    },
    orderBy: { createdAt: "asc" },
    take: 25,
  });

  const summary = { checked: stuck.length, delivered: 0, refunded: 0, pending: 0 };

  for (const tx of stuck) {
    let engineProvider = "";
    try {
      const pm = tx.providerMeta ? JSON.parse(tx.providerMeta) : {};
      engineProvider = String(pm.engineProvider || "");
    } catch {
      engineProvider = "";
    }
    if (!engineProvider || !tx.providerRef) {
      summary.pending += 1;
      continue;
    }

    try {
      const res = await requeryVtuOrder({
        service: tx.service,
        engineProvider,
        providerRef: tx.providerRef,
      });

      if (res.status === "success") {
        const claimed = await prisma.transaction.updateMany({
          where: { id: tx.id, status: "PROCESSING" },
          data: {
            status: "DELIVERED",
            deliveredAt: new Date(),
          },
        });
        if (claimed.count === 1 && tx.userId) {
          const amt = Number(tx.amount);
          await trackVolumeAndMaybePromote({ userId: tx.userId, amount: amt });
          await awardPurchaseCommission({
            buyerId: tx.userId,
            amount: amt,
            transactionId: tx.id,
          });
          await maybeSignupBonus({ userId: tx.userId, transactionId: tx.id });
          await invalidate([CacheTags.wallet(tx.userId), CacheTags.admin], true).catch(
            () => {}
          );
          summary.delivered += 1;
        }
      } else if (res.status === "failed") {
        if (!tx.userId) continue;
        const amt = Number(tx.amount);
        const didRefund = await runWalletTransaction(
          async (db) => {
            const claimed = await db.transaction.updateMany({
              where: { id: tx.id, status: "PROCESSING" },
              data: {
                status: "REFUNDED",
                failureReason: res.message || "Provider confirmed failed on requery",
              },
            });
            if (claimed.count !== 1) return false;
            await creditWalletInTx(db, {
              userId: tx.userId!,
              amount: amt,
              transactionId: tx.id,
              memo: `Reconcile refund ${tx.orderRef}`,
            });
            return true;
          },
          [tx.userId]
        );
        if (didRefund) {
          await invalidate([CacheTags.wallet(tx.userId), CacheTags.admin], true).catch(
            () => {}
          );
          summary.refunded += 1;
        }
      } else {
        summary.pending += 1;
      }
    } catch (e) {
      console.error("[cron/reconcile] error for", tx.orderRef, e);
      summary.pending += 1;
    }
  }

  return NextResponse.json({ ok: true, ...summary, at: new Date().toISOString() });
}
