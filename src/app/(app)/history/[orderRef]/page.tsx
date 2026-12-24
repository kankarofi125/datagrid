import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { ReceiptViews } from "@/components/history/ReceiptViews";
import { faceValueOf, transferInParties, type TransferIn } from "@/lib/receipt-text";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ orderRef: string }>;
}) {
  const { orderRef } = await params;
  const session = await getSession();
  if (!session.isLoggedIn || !session.userId) notFound();

  const tx = await prisma.transaction.findUnique({
    where: { orderRef },
    include: {
      user: { select: { name: true, phoneLocal: true } },
    },
  });
  if (!tx) notFound();

  const isOwner = tx.userId === session.userId;
  if (!isOwner) notFound();

  let trail: { at: string; status: string; note?: string }[] = [];
  let planName: string | null = null;
  try {
    trail = JSON.parse(tx.statusTrail);
  } catch {
    trail = [];
  }
  let incoming = false;
  let transferIn: TransferIn | null = null;
  let faceValue: number | null = null;
  try {
    const meta = tx.meta ? JSON.parse(tx.meta) : null;
    incoming = meta?.direction === "IN";
    transferIn = transferInParties(tx.service, meta, tx.phone, tx.user);
    planName = typeof meta?.planName === "string" ? meta.planName : null;
    faceValue = faceValueOf(meta);
  } catch {
    planName = null;
  }

  const channel =
    tx.service === "WALLET_FUND"
      ? tx.fundingProvider === "PAYRANT"
        ? "PalmPay Virtual Account"
        : tx.fundingProvider === "MONNIFY"
          ? "Monnify Bank Transfer"
          : "Dedicated Virtual Account"
      : tx.service === "WALLET_TRANSFER"
        ? "DataGrid Instant Transfer"
        : tx.service === "COMMISSION_PAYOUT"
          ? "Commission Balance"
          : "DataGrid Wallet";

  return (
    <ReceiptViews
      tx={{
        orderRef: tx.orderRef,
        service: tx.service,
        status: tx.status,
        amount: Number(tx.amount),
        phone: tx.phone,
        networkCode: tx.networkCode,
        planId: tx.planId,
        meterNumber: tx.meterNumber,
        smartCardNumber: tx.smartCardNumber,
        customerName: tx.customerName,
        payerName: tx.user?.name || tx.user?.phoneLocal || null,
        channel,
        incoming,
        transferIn,
        token: tx.token,
        planName,
        faceValue,
        issuedAt: (tx.deliveredAt || tx.createdAt).toISOString(),
        trail,
      }}
    />
  );
}
