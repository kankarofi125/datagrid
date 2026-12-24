"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import { TokenReceipt } from "@/components/buy/TokenReceipt";
import { CheckoutLayout, CheckoutUnavailable, FormBlock } from "@/components/services/CheckoutLayout";
import { formatPrice } from "@/lib/money";
import { faceValueOf } from "@/lib/receipt-text";
import { CheckoutSkeleton } from "@/components/services/CheckoutSkeleton";
import { usePrices } from "@/hooks/usePrices";
import { usePurchase } from "@/hooks/usePurchase";

/** What is sold, without the exam body in front: "NABTEB Result Checker" stands next to "NABTEB". */
function productOf(exam: { code: string; packages: { name: string }[] }): string {
  return exam.packages[0]?.name.replace(exam.code, "").trim() || "Result checker";
}

export default function ExamPinsService() {
  const router = useRouter();
  const { prices, failed, reload } = usePrices();
  const purchase = usePurchase({ endpoint: "/api/vtu/pins", onPricesMoved: reload });
  const { order } = purchase;
  /** Null until there is a list to take the first one from. */
  const [billerCode, setBillerCode] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  const billers = prices?.billers.filter((b) => b.category === "EXAM") ?? [];
  if (billerCode === null && billers[0]) setBillerCode(billers[0].code);
  const biller = billers.find((b) => b.code === billerCode);
  const unitPrice = biller?.packages[0]?.price ?? 0;
  const total = Math.round(unitPrice * 100 * quantity) / 100;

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

  function openSheet() {
    purchase.setError(null);
    if (!biller) {
      purchase.setError("Select an exam body");
      return;
    }
    purchase.begin(total, { billerCode: biller.code, quantity });
  }

  const product = biller ? productOf(biller) : "";
  const quantityLabel = `${quantity} pin${quantity > 1 ? "s" : ""}`;
  const closeReceipt = () => router.push(`/history/${order?.orderRef}`);

  return (
    <>
      <CheckoutLayout
        onSubmit={openSheet}
        service="Exam pins"
        rows={[
          { label: "Exam", value: biller?.code },
          { label: "Product", value: product },
          { label: "Quantity", value: quantityLabel },
          { label: "Price per pin", value: biller ? formatPrice(unitPrice) : "" },
        ]}
        total={total}
        balance={purchase.balance}
        disabled={!biller}
        disabledHint="Choose an exam body"
        error={purchase.error}
      >
        <FormBlock title="Exam body">
          {billers.length === 0 ? (
            <p className="rounded-[18px] bg-well px-4 py-6 text-sm font-semibold text-ink/72">
              No exam pins are available right now.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3" role="group" aria-label="Exam body">
              {billers.map((b) => (
                <button
                  key={b.code}
                  type="button"
                  aria-pressed={billerCode === b.code}
                  onClick={() => setBillerCode(b.code)}
                  className="option-card pressable flex min-h-36 min-w-0 flex-col items-start p-4 text-left"
                >
                  <span className="display max-w-full truncate text-[26px]">{b.code}</span>
                  <span className="mt-1 line-clamp-2 text-xs text-ink/65">
                    {productOf(b)}
                  </span>
                  <span className="num mt-auto pt-3 text-base font-bold">
                    {formatPrice(b.packages[0].price)}
                  </span>
                </button>
              ))}
            </div>
          )}
          <p className="text-xs text-ink/65">
            Result-checker pins arrive in the app. Copy the pin and use it on the exam body portal.
          </p>
        </FormBlock>

        <FormBlock title="Quantity" aside={<span className="text-xs font-semibold text-ink/65">1 to 5 pins</span>}>
          <div className="flex items-center gap-1.5" role="group" aria-label="Pin quantity">
            <button
              type="button"
              aria-label="Remove one pin"
              disabled={quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="pressable grid h-16 w-16 place-items-center rounded-[18px] bg-well text-ink hover:bg-well-2 disabled:opacity-40"
            >
              <span aria-hidden className="h-0.5 w-4 rounded-[1px] bg-ink" />
            </button>
            <output aria-live="polite" className="num display w-20 text-center text-[44px] text-ink">
              {quantity}
            </output>
            <button
              type="button"
              aria-label="Add one pin"
              disabled={quantity >= 5}
              onClick={() => setQuantity((q) => Math.min(5, q + 1))}
              className="pressable grid h-16 w-16 place-items-center rounded-[18px] bg-well text-ink hover:bg-well-2 disabled:opacity-40"
            >
              <Icon name="plus" size={20} />
            </button>
          </div>
        </FormBlock>
      </CheckoutLayout>

      <ConfirmPurchaseSheet
        {...purchase.sheet}
        what={`${billerCode} ${product}`}
        rows={[{ label: "Quantity", value: quantityLabel, mono: true }]}
        delivered={
          !order ? null : order.token ? (
            <TokenReceipt
              orderRef={order.orderRef}
              token={order.token}
              service="EXAM_PIN"
              label={`${billerCode} PIN`}
              status={order.status}
              issuedAt={order.deliveredAt}
              amount={order.amount}
              faceValue={faceValueOf(order.meta)}
              meta={biller?.packages[0]?.name}
              onDone={closeReceipt}
            />
          ) : (
            <ReceiptCard
              orderRef={order.orderRef}
              service="EXAM_PIN"
              status={order.status}
              issuedAt={order.deliveredAt}
              amount={order.amount}
              faceValue={faceValueOf(order.meta)}
              planName={biller?.packages[0]?.name}
              onClose={closeReceipt}
            />
          )
        }
      />
    </>
  );
}
