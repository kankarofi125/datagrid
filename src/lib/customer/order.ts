import "server-only";

import { prisma } from "@/lib/db";
import { faceValueOf, transferInParties, type TransferIn } from "@/lib/receipt-text";

/** One of the customer's own orders as its receipt shows it. Null for anybody else's. */
export async function loadOrder(userId: string, orderRef: string) {
  const tx = await prisma.transaction.findUnique({
    where: { orderRef },
    include: {
      user: { select: { name: true, phoneLocal: true } },
    },
  });
  if (!tx || tx.userId !== userId) return null;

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

  return {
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
  };
}
