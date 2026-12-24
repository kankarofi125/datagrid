import type { DisputeStatus, TxService } from "@prisma/client";
import { adminGate } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { refundableForEach, refundByHandInTx } from "@/lib/orders/settle";
import { invalidateWalletCache, runWalletTransaction, WalletError } from "@/lib/wallet/service";
import { cached, CacheKeys, CacheTags, CacheTTL, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { getClientIp } from "@/lib/rate-limit";

const REFUNDABLE_SERVICES: TxService[] = [
  "AIRTIME",
  "DATA",
  "ELECTRICITY",
  "CABLE",
  "EXAM_PIN",
];

const isOpenStatus = (status: DisputeStatus) => status === "OPEN" || status === "INVESTIGATING";

/** Undoes everything a refund had started. */
class NothingOwed extends Error {}

const VALID_STATUSES: DisputeStatus[] = [
  "OPEN",
  "INVESTIGATING",
  "RESOLVED",
  "REJECTED",
];

export async function GET() {
  const { error } = await adminGate();
  if (error) return error;

  const data = await cached(
    CacheKeys.adminDisputes(),
    async () => {
      const disputes = await prisma.dispute.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          user: { select: { phoneLocal: true, name: true } },
          transaction: {
            select: { id: true, userId: true, orderRef: true, amount: true, status: true, service: true },
          },
        },
      });
      const refundable = await refundableForEach(
        prisma,
        disputes
          .filter((dispute) => isOpenStatus(dispute.status))
          .map((dispute) => dispute.transaction)
          .filter((order) => REFUNDABLE_SERVICES.includes(order.service))
      );

      return {
        disputes: disputes.map((dispute) => ({
          id: dispute.id,
          reason: dispute.reason,
          status: dispute.status,
          resolution: dispute.resolution,
          createdAt: dispute.createdAt,
          userPhone: dispute.user.phoneLocal,
          orderRef: dispute.transaction.orderRef,
          amount: Number(dispute.transaction.amount),
          /** What "Resolve with refund" would pay right now. */
          refundable: (isOpenStatus(dispute.status) && refundable.get(dispute.transactionId)) || 0,
          txStatus: dispute.transaction.status,
          service: dispute.transaction.service,
        })),
      };
    },
    { ttl: CacheTTL.realtime, tags: [CacheTags.admin] }
  );

  return privateJson(data);
}

export async function POST(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  if (body.action === "open") {
    const orderRef = String(body.orderRef || "").trim();
    const reason = String(body.reason || "Customer complaint")
      .trim()
      .slice(0, 400);
    if (!orderRef || !reason) {
      return privateJson(
        { error: "orderRef and reason required" },
        { status: 400 }
      );
    }

    const tx = await prisma.transaction.findUnique({ where: { orderRef } });
    if (!tx || !tx.userId) {
      return privateJson({ error: "Transaction not found" }, { status: 404 });
    }
    if (!REFUNDABLE_SERVICES.includes(tx.service)) {
      return privateJson(
        { error: "Only VTU purchase transactions can be disputed" },
        { status: 400 }
      );
    }
    // An order that has ended can still be repaired while money is owed on it.
    if (
      tx.status !== "DELIVERED" &&
      tx.status !== "PROCESSING" &&
      !(await refundableForEach(prisma, [tx])).get(tx.id)
    ) {
      return privateJson(
        { error: "Transaction is not eligible for dispute" },
        { status: 400 }
      );
    }

    const existing = await prisma.dispute.findFirst({
      where: {
        transactionId: tx.id,
        status: { in: ["OPEN", "INVESTIGATING"] },
      },
    });
    if (existing) {
      return privateJson(
        { error: "An open dispute already exists for this order" },
        { status: 409 }
      );
    }

    const d = await prisma.dispute.create({
      data: {
        userId: tx.userId,
        transactionId: tx.id,
        reason,
        status: "OPEN",
      },
    });
    await writeAudit({
      actorId: session!.userId,
      action: "DISPUTE_OPEN",
      entityType: "Dispute",
      entityId: d.id,
      ip: getClientIp(req),
      after: { orderRef, service: tx.service },
    });
    await invalidate(CacheTags.admin, true).catch(() => {});
    return privateJson({ ok: true, id: d.id });
  }

  return privateJson({ error: "Unknown action" }, { status: 400 });
}

export async function PATCH(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "").trim();
  const status = String(body.status || "").toUpperCase() as DisputeStatus;
  const wantRefund = Boolean(body.refund);
  const resolution =
    typeof body.resolution === "string"
      ? body.resolution.trim().slice(0, 500)
      : undefined;

  if (!id || !VALID_STATUSES.includes(status)) {
    return privateJson({ error: "Invalid dispute id or status" }, { status: 400 });
  }

  const dispute = await prisma.dispute.findUnique({
    where: { id },
    include: { transaction: true },
  });
  if (!dispute) {
    return privateJson({ error: "Not found" }, { status: 404 });
  }
  if (!isOpenStatus(dispute.status)) {
    return privateJson(
      { error: "Dispute is already finalized" },
      { status: 409 }
    );
  }

  if (wantRefund && status !== "RESOLVED") {
    return privateJson(
      { error: "Money only goes back when the dispute is resolved." },
      { status: 400 }
    );
  }
  if (wantRefund && !REFUNDABLE_SERVICES.includes(dispute.transaction.service)) {
    return privateJson(
      { error: "Non-purchase transactions cannot be refunded via disputes" },
      { status: 400 }
    );
  }

  let refund: Awaited<ReturnType<typeof refundByHandInTx>> = null;
  try {
    refund = await runWalletTransaction(async (db) => {
      const disputeClaim = await db.dispute.updateMany({
        where: { id, status: { in: ["OPEN", "INVESTIGATING"] } },
        data: {
          status,
          resolution: resolution ?? dispute.resolution,
          resolvedBy: session!.userId,
        },
      });
      if (disputeClaim.count !== 1) throw new WalletError("Dispute already finalized", "INVALID");
      if (!wantRefund) return null;
      const paid = await refundByHandInTx(db, dispute.transactionId, "Dispute refund");
      if (!paid) throw new NothingOwed();
      return paid;
    });
  } catch (e) {
    if (e instanceof NothingOwed) {
      return privateJson(
        {
          error:
            "Nothing is owed on this order: the wallet was never charged for it, or the money is already back. Resolve it without a refund.",
          code: "NOTHING_OWED",
        },
        { status: 409 }
      );
    }
    if (e instanceof WalletError) {
      const busy = e.code === "CONFLICT";
      return privateJson(
        { error: busy ? "This order was changed at the same moment. Try again." : e.message },
        { status: 409 }
      );
    }
    throw e;
  }
  await Promise.all((refund?.touched ?? []).map(invalidateWalletCache));

  await writeAudit({
    actorId: session!.userId,
    action: "DISPUTE_UPDATE",
    entityType: "Dispute",
    entityId: id,
    ip: getClientIp(req),
    before: { status: dispute.status, txStatus: refund?.from ?? dispute.transaction.status },
    after: { status, refunded: Boolean(refund), amount: refund?.amount },
  });
  await invalidate(CacheTags.admin, true).catch(() => {});

  return privateJson({ ok: true, refunded: Boolean(refund), amount: refund?.amount });
}
