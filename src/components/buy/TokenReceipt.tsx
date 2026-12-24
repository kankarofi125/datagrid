"use client";

import { ReceiptCard } from "@/components/buy/ReceiptCard";

export function TokenReceipt({
  orderRef,
  token,
  service,
  label = "Electricity token",
  amount,
  faceValue,
  meterNumber,
  customerName,
  meta,
  status,
  issuedAt,
  onDone,
}: {
  orderRef: string;
  token: string;
  service: string;
  label?: string;
  amount: number;
  faceValue?: number | null;
  meterNumber?: string | null;
  customerName?: string | null;
  meta?: string;
  status?: string;
  issuedAt?: string | null;
  onDone?: () => void;
}) {
  return (
    <ReceiptCard
      orderRef={orderRef}
      service={service}
      status={status}
      issuedAt={issuedAt}
      amount={amount}
      faceValue={faceValue}
      planName={meta}
      meterNumber={meterNumber}
      customerName={customerName}
      token={token}
      tokenLabel={label}
      onClose={onDone}
      celebrate
    />
  );
}
