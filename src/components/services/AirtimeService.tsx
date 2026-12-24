"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/Input";
import { NetworkSquares } from "@/components/ui/NetworkSquares";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import { CheckoutLayout, CheckoutUnavailable, FormBlock } from "@/components/services/CheckoutLayout";
import { RecipientPicker } from "@/components/services/RecipientPicker";
import {
  detectNetwork,
  formatPhoneDisplay,
  NETWORK_LABELS,
  toLocalPhone,
  type NetworkCode,
} from "@/lib/phone";
import { formatNaira, formatPrice } from "@/lib/money";
import { AIRTIME_NETWORKS, airtimeCharge } from "@/lib/pricing/rules";
import { faceValueOf, valueRows } from "@/lib/receipt-text";
import { CheckoutSkeleton } from "@/components/services/CheckoutSkeleton";
import { usePrices } from "@/hooks/usePrices";
import { usePurchase } from "@/hooks/usePurchase";

const QUICK = [100, 200, 500, 1000, 2000, 5000];

export default function AirtimeService({
  initialPhone,
  initialAmount,
  selfPhone,
}: {
  initialPhone?: string;
  initialAmount?: string;
  selfPhone?: string;
}) {
  const router = useRouter();
  const { prices, failed, reload } = usePrices();
  const purchase = usePurchase({ endpoint: "/api/vtu/airtime", onPricesMoved: reload });
  const { order } = purchase;
  const [phone, setPhone] = useState(initialPhone || "");
  const [manualNetwork, setManualNetwork] = useState<NetworkCode | null>(null);
  const [amount, setAmount] = useState(initialAmount || "500");

  if (failed) {
    return (
      <CheckoutUnavailable
        title="Prices could not load"
        text="Check your connection and try again."
        onRetry={reload}
      />
    );
  }
  if (!prices || !purchase.ready) {
    return <CheckoutSkeleton />;
  }

  const network = manualNetwork ?? detectNetwork(phone);
  const local = toLocalPhone(phone);
  const n = Number(amount) || 0;
  const onSale = (code: NetworkCode) => prices.networks.some((x) => x.code === code && x.airtime);
  const isOff = network !== null && !onSale(network);
  const rate = prices.networks.find((x) => x.code === network)?.airtimeRate ?? 100;
  const total = airtimeCharge(n, rate);
  const naira = (rows: ReturnType<typeof valueRows>) =>
    rows.map((row) => ({ label: row.label, value: formatNaira(row.naira) }));

  function openSheet() {
    purchase.setError(null);
    if (!local) {
      purchase.setError("Enter a valid Nigerian phone number");
      return;
    }
    if (!network) {
      purchase.setError("Select a network for this phone number");
      return;
    }
    if (n < 100 || n > 100000) {
      purchase.setError("Airtime must be ₦100 – ₦100,000");
      return;
    }
    purchase.begin(total, { phone: local, amount: n, networkCode: network });
  }

  return (
    <>
      <CheckoutLayout
        onSubmit={openSheet}
        service="Airtime"
        rows={[
          { label: "Recipient", value: local ? formatPhoneDisplay(local) : "" },
          { label: "Network", value: network ? NETWORK_LABELS[network] : "" },
          ...naira(valueRows("AIRTIME", total, n)),
        ]}
        total={total}
        balance={purchase.balance}
        disabled={!local || !network || isOff || n < 100}
        disabledHint={
          !local
            ? "Enter a number"
            : !network
              ? "Choose a network"
              : isOff
                ? `${NETWORK_LABELS[network]} airtime is not available right now`
                : "Minimum is ₦100"
        }
        error={purchase.error}
      >
        <FormBlock title="Recipient">
          <RecipientPicker
            value={phone}
            onChange={(next) => {
              setPhone(next);
              setManualNetwork(null);
            }}
            selfPhone={selfPhone}
          />
          <div role="group" aria-label="Mobile network">
            <p className="mb-1.5 text-xs font-semibold text-ink/65">
              Network
              {network && <span className="font-medium"> · {manualNetwork ? "chosen by you" : "detected"}</span>}
            </p>
            <NetworkSquares
              value={network}
              onChange={setManualNetwork}
              disabled={(code) => !AIRTIME_NETWORKS.includes(code) || !onSale(code)}
            />
            {AIRTIME_NETWORKS.some((code) => !onSale(code)) && (
              <p className="mt-1.5 text-xs font-medium text-ink/65">
                Unavailable now: {AIRTIME_NETWORKS.filter((code) => !onSale(code)).map((code) => NETWORK_LABELS[code]).join(", ")}
              </p>
            )}
          </div>
        </FormBlock>

        <FormBlock
          title="Amount"
          aside={
            rate !== 100 && (
              <span className="num text-xs font-semibold text-ink/65">
                You pay {formatPrice(rate)} for every ₦100
              </span>
            )
          }
        >
          <div className="grid grid-cols-3 gap-1.5 xl:grid-cols-6" role="group" aria-label="Quick airtime amounts">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                aria-pressed={n === q}
                onClick={() => setAmount(String(q))}
                className="option-card pressable num display min-h-16 min-w-0 px-2.5 text-left text-xl"
              >
                {formatNaira(q, { compact: true })}
              </button>
            ))}
          </div>
          <Input
            label="Or enter an amount"
            mono
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            hint="Minimum ₦100, maximum ₦100,000"
            className="h-14! text-2xl! font-bold"
          />
        </FormBlock>
      </CheckoutLayout>

      <ConfirmPurchaseSheet
        {...purchase.sheet}
        what={`${network ? `${NETWORK_LABELS[network]} ` : ""}airtime`}
        to={local ? formatPhoneDisplay(local) : ""}
        rows={naira(valueRows("AIRTIME", purchase.amount, n)).map((row) => ({ ...row, mono: true }))}
        delivered={
          order && (
            <ReceiptCard
              orderRef={order.orderRef}
              service="AIRTIME"
              status={order.status}
              issuedAt={order.deliveredAt}
              amount={order.amount}
              faceValue={faceValueOf(order.meta)}
              phone={local}
              networkCode={network}
              celebrate
              onClose={() => router.push(`/history/${order.orderRef}`)}
            />
          )
        }
      />
    </>
  );
}
