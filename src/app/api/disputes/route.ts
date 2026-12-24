import type { TxService } from "@prisma/client";
import { requireUser } from "@/lib/auth/session";
import { CacheTags, invalidate } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";

const DISPUTABLE_SERVICES = new Set<TxService>([
  "AIRTIME",
  "DATA",
  "ELECTRICITY",
  "CABLE",
  "EXAM_PIN",
]);

/** User opens a dispute on their own VTU purchase order */
export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const orderRef = String(body.orderRef || "").trim();
  const reason = String(body.reason || "").trim().slice(0, 500);
  if (!orderRef || reason.length < 3) {
    return privateJson(
      { error: orderRef ? "Tell us in a few words what went wrong." : "Order not found" },
      { status: 400 }
    );
  }

  const tx = await prisma.transaction.findFirst({
    where: { orderRef, userId: session.userId },
  });
  if (!tx) return privateJson({ error: "Order not found" }, { status: 404 });

  if (!DISPUTABLE_SERVICES.has(tx.service)) {
    return privateJson(
      { error: "Only VTU purchase orders can be disputed" },
      { status: 400 }
    );
  }

  if (tx.status !== "DELIVERED" && tx.status !== "PROCESSING") {
    return privateJson(
      { error: "This order has already been refunded or failed" },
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
      { error: "Dispute already open", id: existing.id },
      { status: 409 }
    );
  }

  const d = await prisma.dispute.create({
    data: {
      userId: session.userId,
      transactionId: tx.id,
      reason,
      status: "OPEN",
    },
  });
  await invalidate(CacheTags.admin, true).catch(() => {});

  return privateJson({ ok: true, id: d.id });
}
