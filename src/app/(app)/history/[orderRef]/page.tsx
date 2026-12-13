import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { ReceiptViews } from "@/components/history/ReceiptViews";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ orderRef: string }>;
}) {
  const { orderRef } = await params;
  const session = await getSession();
  if (!session.isLoggedIn || !session.userId) notFound();

  const tx = await prisma.transaction.findUnique({ where: { orderRef } });
  if (!tx) notFound();

  const isOwner = tx.userId === session.userId;
  let isStaff = false;
  if (!isOwner && session.adminUsername) {
    const actor = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { role: true, isActive: true },
    });
    isStaff = Boolean(
      actor?.isActive &&
        (actor.role === "ADMIN" || actor.role === "SUPER_ADMIN")
    );
  }
  if (!isOwner && !isStaff) notFound();

  let trail: { at: string; status: string; note?: string }[] = [];
  let planName: string | null = null;
  try {
    trail = JSON.parse(tx.statusTrail);
  } catch {
    trail = [];
  }
  try {
    const meta = tx.meta ? JSON.parse(tx.meta) : null;
    planName = typeof meta?.planName === "string" ? meta.planName : null;
  } catch {
    planName = null;
  }

  return (
    <ReceiptViews
      tx={{
        orderRef: tx.orderRef,
        service: tx.service,
        status: tx.status,
        amount: Number(tx.amount),
        phone: tx.phone,
        networkCode: tx.networkCode,
        meterNumber: tx.meterNumber,
        smartCardNumber: tx.smartCardNumber,
        customerName: tx.customerName,
        token: tx.token,
        planName,
        issuedAt: (tx.deliveredAt || tx.createdAt).toISOString(),
        trail,
      }}
    />
  );
}
