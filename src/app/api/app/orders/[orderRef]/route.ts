import { loadOrder } from "@/lib/customer/order";
import { requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

/** One of the customer's own orders, as the receipt in the phone app shows it. */
export async function GET(_req: Request, { params }: { params: Promise<{ orderRef: string }> }) {
  const session = await requireUser();
  if (!session?.userId) return privateJson({ error: "Unauthorized" }, { status: 401 });

  const order = await loadOrder(session.userId, (await params).orderRef);
  return order
    ? privateJson({ order })
    : privateJson({ error: "Order not found" }, { status: 404 });
}
