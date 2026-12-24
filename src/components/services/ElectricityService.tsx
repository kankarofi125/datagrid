"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import { TokenReceipt } from "@/components/buy/TokenReceipt";
import {
  CheckoutLayout,
  CheckoutUnavailable,
  FormBlock,
  FormError,
  VerifiedName,
} from "@/components/services/CheckoutLayout";
import { formatNaira, formatPrice } from "@/lib/money";
import { electricityCharge } from "@/lib/pricing/rules";
import { faceValueOf, numberCheckError, valueRows } from "@/lib/receipt-text";
import { CheckoutSkeleton } from "@/components/services/CheckoutSkeleton";
import { usePrices } from "@/hooks/usePrices";
import { usePurchase } from "@/hooks/usePurchase";

type MeterType = "prepaid" | "postpaid";

const QUICK = [1000, 2000, 5000, 10000];

const DISCO_LABELS: Record<string, string> = {
  IKEDC: "IKEDC — Ikeja Electric",
  EKEDC: "EKEDC — Eko Electric",
  AEDC: "AEDC — Abuja Electric",
  KEDCO: "KEDCO — Kano Electric",
  EEDC: "EEDC — Enugu Electric",
  PHED: "PHED — Port Harcourt Electric",
  IBEDC: "IBEDC — Ibadan Electric",
  KAEDCO: "KAEDCO — Kaduna Electric",
  JEDC: "JEDC — Jos Electric",
  BEDC: "BEDC — Benin Electric",
  YEDC: "YEDC — Yola Electric",
};

export default function ElectricityService() {
  const router = useRouter();
  const { prices, failed, reload } = usePrices();
  const purchase = usePurchase({ endpoint: "/api/vtu/electricity", onPricesMoved: reload });
  const { order } = purchase;
  /** Null until there is a list to take the first one from. */
  const [disco, setDisco] = useState<string | null>(null);
  const [meterType, setMeterType] = useState<MeterType>("prepaid");
  const [meter, setMeter] = useState("");
  const [amount, setAmount] = useState("2000");
  /** The answer to the last check, tied to the company, meter type and number it was asked about. */
  const [check, setCheck] = useState<{ key: string; name?: string; error?: string } | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const latestCheck = useRef("");

  const billers = prices?.billers.filter((b) => b.category === "ELECTRICITY") ?? [];
  if (disco === null && billers[0]) setDisco(billers[0].code);
  const biller = billers.find((b) => b.code === disco);
  const n = Number(amount) || 0;
  const serviceCharge = biller?.serviceCharge ?? 0;
  const total = n > 0 ? electricityCharge(n, serviceCharge) : 0;
  const meterClean = meter.replace(/\D/g, "");
  const checkKey = `${biller?.code ?? ""}|${meterType}|${meterClean}`;
  const current = check?.key === checkKey ? check : null;
  const customerName = current?.name ?? null;
  const validating = checking === checkKey;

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

  async function validateMeter() {
    purchase.setError(null);
    setCheck(null);
    if (!biller || meterClean.length < 10 || meterClean.length > 16) {
      purchase.setError("Select a DisCo and enter a 10–16 digit meter / account number");
      return;
    }
    const key = checkKey;
    latestCheck.current = key;
    setChecking(key);
    try {
      const res = await fetch("/api/vtu/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "METER", disco: biller.code, meter: meterClean, meterType }),
      });
      const data = await res.json();
      if (latestCheck.current !== key) return;
      if (data.code === "OFF_SALE") {
        // Not tied to the company: it leaves the list on reload.
        purchase.setError(data.error);
        void reload();
      } else if (!res.ok) {
        setCheck({ key, error: numberCheckError(data.error) });
      } else {
        setCheck({ key, name: data.customerName });
      }
    } catch {
      if (latestCheck.current === key) setCheck({ key, error: numberCheckError(null) });
    } finally {
      if (latestCheck.current === key) setChecking(null);
    }
  }

  function openSheet() {
    purchase.setError(null);
    if (!biller || !customerName) {
      purchase.setError("Validate the meter number first to confirm the customer name");
      return;
    }
    if (n < 500 || n > 200000) {
      purchase.setError("Amount must be ₦500 – ₦200,000");
      return;
    }
    purchase.begin(total, {
      billerCode: biller.code,
      meter: meterClean,
      meterType,
      amount: n,
      customerName,
    });
  }

  const discoName = disco ? DISCO_LABELS[disco.toUpperCase()] || disco : "";
  const meterTypeLabel = meterType === "postpaid" ? "Postpaid" : "Prepaid";
  const metaLine = `${disco} · ${meterClean}`;
  const naira = (rows: ReturnType<typeof valueRows>) =>
    rows.map((row) => ({ label: row.label, value: formatNaira(row.naira) }));
  const blockError = current?.error ?? purchase.error;
  const closeReceipt = () => router.push(`/history/${order?.orderRef}`);

  return (
    <>
      <CheckoutLayout
        onSubmit={() => {
          if (customerName) openSheet();
          else validateMeter();
        }}
        service="Electricity"
        rows={[
          { label: "DisCo", value: biller ? discoName : "" },
          { label: "Meter type", value: meterTypeLabel },
          { label: "Meter", value: meterClean },
          { label: "Customer", value: customerName },
          ...naira(valueRows("ELECTRICITY", total, n)),
        ]}
        total={total}
        balance={purchase.balance}
        disabled={!customerName || n < 500}
        disabledHint={
          !biller
            ? "Choose a distribution company"
            : !customerName
              ? "Validate your meter first"
              : "Minimum is ₦500"
        }
        error={customerName ? purchase.error : null}
      >
        <FormBlock
          title="Distribution company"
          aside={<span className="num text-xs font-semibold text-ink/65">{billers.length} available</span>}
        >
          {billers.length === 0 ? (
            <p className="rounded-[18px] bg-well px-4 py-6 text-sm font-semibold text-ink/72">
              No distribution company is available right now.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 xl:grid-cols-6" role="group" aria-label="Distribution company">
              {billers.map((b) => {
                const area = (DISCO_LABELS[b.code.toUpperCase()] || b.name).split(" — ").pop();
                return (
                  <button
                    key={b.code}
                    type="button"
                    aria-pressed={disco === b.code}
                    onClick={() => {
                      setDisco(b.code);
                      purchase.setError(null);
                    }}
                    className="option-card pressable flex min-h-[4.5rem] min-w-0 flex-col justify-end gap-0.5 px-2.5 py-2.5 text-left"
                  >
                    <span className="max-w-full truncate text-sm font-bold">{b.code}</span>
                    <span className="line-clamp-2 text-[11px] leading-[14px] text-ink/65">
                      {area?.replace(/ (Electric)$/, "")}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </FormBlock>

        <div className="bento items-start xl:grid-cols-2">
          <FormBlock title="Meter">
            <div className="segmented flex w-full" role="group" aria-label="Meter type">
              {(["prepaid", "postpaid"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={meterType === t}
                  onClick={() => {
                    setMeterType(t);
                    purchase.setError(null);
                  }}
                >
                  {t === "prepaid" ? "Prepaid" : "Postpaid"}
                </button>
              ))}
            </div>
            <Input
              label={
                meterType === "postpaid"
                  ? "Account / meter number (10–16 digits)"
                  : "Meter number (11–13 digits)"
              }
              mono
              inputMode="numeric"
              maxLength={16}
              value={meter}
              onChange={(e) => {
                setMeter(e.target.value.replace(/\D/g, "").slice(0, 16));
                purchase.setError(null);
              }}
              placeholder="04123456789"
              className="h-14! text-xl! font-bold"
            />
            {customerName ? (
              <VerifiedName label="Verified meter holder" name={customerName} reference={metaLine} />
            ) : (
              <>
                <Button variant="secondary" size="lg" fullWidth onClick={validateMeter} loading={validating}>
                  {validating ? "Validating…" : "Validate meter"}
                </Button>
                <FormError message={blockError} />
              </>
            )}
          </FormBlock>

          <FormBlock
            title="Amount"
            aside={
              serviceCharge > 0 && (
                <span className="num text-xs font-semibold text-ink/65">
                  + {formatPrice(serviceCharge)} service charge
                </span>
              )
            }
          >
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Quick electricity amounts">
              {QUICK.map((q) => (
                <button
                  key={q}
                  type="button"
                  aria-pressed={n === q}
                  onClick={() => setAmount(String(q))}
                  className="option-card pressable num display min-h-14 px-3 text-left text-xl"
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
              hint="Minimum ₦500, maximum ₦200,000"
              className="h-14! text-2xl! font-bold"
            />
          </FormBlock>
        </div>
      </CheckoutLayout>

      <ConfirmPurchaseSheet
        {...purchase.sheet}
        what={`${meterTypeLabel} electricity`}
        to={customerName || undefined}
        rows={[
          { label: "DisCo", value: discoName },
          { label: "Meter type", value: meterTypeLabel },
          { label: "Meter", value: meterClean, mono: true },
          { label: "Customer", value: customerName ?? "" },
          ...naira(valueRows("ELECTRICITY", purchase.amount, n)).map((row) => ({ ...row, mono: true })),
        ]}
        delivered={
          !order ? null : order.token ? (
            <TokenReceipt
              orderRef={order.orderRef}
              token={order.token}
              service="ELECTRICITY"
              status={order.status}
              issuedAt={order.deliveredAt}
              amount={order.amount}
              faceValue={faceValueOf(order.meta)}
              meterNumber={meterClean}
              customerName={customerName}
              meta={discoName}
              onDone={closeReceipt}
            />
          ) : (
            <ReceiptCard
              orderRef={order.orderRef}
              service="ELECTRICITY"
              status={order.status}
              issuedAt={order.deliveredAt}
              amount={order.amount}
              faceValue={faceValueOf(order.meta)}
              meterNumber={meterClean}
              customerName={customerName}
              planName={discoName}
              onClose={closeReceipt}
            />
          )
        }
      />
    </>
  );
}
