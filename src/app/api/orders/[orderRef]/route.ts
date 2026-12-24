import { afterResponse } from "@/lib/after-response";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { isOpen } from "@/lib/orders/settle";
import { checkOrder } from "@/lib/orders/watch";
import { getWalletBalance } from "@/lib/wallet/service";

/** How one of the customer's own orders is doing, for a page that is waiting for it. */
export async function GET(_req: Request, { params }: { params: Promise<{ orderRef: string }> }) {
  const session = await requireUser();
  if (!session?.userId) return privateJson({ error: "Unauthorized" }, { status: 401 });

  const { orderRef } = await params;
  const order = await prisma.transaction.findFirst({ where: { orderRef, userId: session.userId } });
  if (!order) return privateJson({ error: "Not found" }, { status: 404 });

  if (isOpen(order)) {
    afterResponse(async () => {
      await checkOrder(order.id);
    });
  }
  return privateJson({
    order: {
      orderRef: order.orderRef,
      status: order.status,
      amount: Number(order.amount),
      token: order.token,
      deliveredAt: order.deliveredAt,
    },
    balance: await getWalletBalance(session.userId),
  });
}
