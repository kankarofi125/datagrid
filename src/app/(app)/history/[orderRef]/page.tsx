import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { ReceiptViews } from "@/components/history/ReceiptViews";
import { loadOrder } from "@/lib/customer/order";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ orderRef: string }>;
}) {
  const { orderRef } = await params;
  const session = await getSession();
  if (!session.isLoggedIn || !session.userId) notFound();

  const tx = await loadOrder(session.userId, orderRef);
  if (!tx) notFound();

  return <ReceiptViews tx={tx} />;
}
