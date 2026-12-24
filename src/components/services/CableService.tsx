"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { PlanGrid } from "@/components/buy/PlanGrid";
import { useEntrance } from "@/components/buy/useEntrance";
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import {
  CheckoutLayout,
  CheckoutUnavailable,
  FormBlock,
  FormError,
  VerifiedName,
} from "@/components/services/CheckoutLayout";
import { formatPrice } from "@/lib/money";
import { faceValueOf, numberCheckError } from "@/lib/receipt-text";
import { CheckoutSkeleton } from "@/components/services/CheckoutSkeleton";
import { usePrices } from "@/hooks/usePrices";
import { usePurchase } from "@/hooks/usePurchase";

export default function CableService() {
  const router = useRouter();
  const { prices, failed, reload } = usePrices();
  const purchase = usePurchase({ endpoint: "/api/vtu/cable", onPricesMoved: reload });
  const { order } = purchase;
  /** Null until there is a list to take the first one from. */
  const [billerCode, setBillerCode] = useState<string | null>(null);
  const [packageCode, setPackageCode] = useState<string | null>(null);
  const [smartCard, setSmartCard] = useState("");
  /** The answer to the last check, tied to the company and number it was asked about. */
  const [check, setCheck] = useState<{ key: string; name?: string; error?: string } | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const latestCheck = useRef("");

  const billers = prices?.billers.filter((b) => b.category === "CABLE") ?? [];
  if (billerCode === null && billers[0]) setBillerCode(billers[0].code);
  const biller = billers.find((b) => b.code === billerCode);
  if (packageCode === null && biller?.packages[0]) setPackageCode(biller.packages[0].code);
  const pkg = biller?.packages.find((p) => p.code === packageCode);
  const total = pkg?.price ?? 0;
  const smartCardClean = smartCard.replace(/\D/g, "");
  const checkKey = `${biller?.code ?? ""}|${smartCardClean}`;
  const current = check?.key === checkKey ? check : null;
  const customerName = current?.name ?? null;
  const validating = checking === checkKey;

  const arriving = useEntrance(billerCode ?? "", { first: false });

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

  async function validateIUC() {
    purchase.setError(null);
    setCheck(null);
    if (!biller || smartCardClean.length < 10 || smartCardClean.length > 16) {
      purchase.setError("Select a cable provider and enter a valid 10–16 digit smartcard / IUC number");
      return;
    }
    const key = checkKey;
    latestCheck.current = key;
    setChecking(key);
    try {
      const res = await fetch("/api/vtu/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "IUC", billerCode: biller.code, smartCard: smartCardClean }),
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
    if (!customerName) {
      purchase.setError("Validate smartcard / IUC first");
      return;
    }
    if (!biller || !pkg) {
      purchase.setError("Select a package");
      return;
    }
    purchase.begin(total, {
      billerCode: biller.code,
      smartCard: smartCardClean,
      packageCode: pkg.code,
      customerName,
    });
  }

  const blockError = current?.error ?? purchase.error;

  return (
    <>
      <CheckoutLayout
        onSubmit={() => {
          if (customerName) openSheet();
          else validateIUC();
        }}
        service="Cable TV"
        rows={[
          { label: "Provider", value: biller?.name },
          { label: "Smartcard / IUC", value: smartCardClean },
          { label: "Customer", value: customerName },
          { label: "Package", value: pkg?.name },
        ]}
        total={total}
        balance={purchase.balance}
        disabled={!customerName || !pkg}
        disabledHint={
          !biller
            ? "Choose a provider"
            : !customerName
              ? "Validate your smartcard first"
              : "Choose a package"
        }
        error={customerName ? purchase.error : null}
      >
        <FormBlock title="Provider and smartcard">
          {billers.length === 0 ? (
            <p className="rounded-[18px] bg-well px-4 py-6 text-sm font-semibold text-ink/72">
              No cable provider is available right now.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="group" aria-label="Cable provider">
              {billers.map((b) => (
                <button
                  key={b.code}
                  type="button"
                  aria-pressed={billerCode === b.code}
                  onClick={() => {
                    setBillerCode(b.code);
                    setPackageCode(b.packages[0]?.code ?? null);
                    purchase.setError(null);
                  }}
                  className="option-card pressable flex min-h-20 min-w-0 flex-col justify-end px-3 py-2.5 text-left"
                >
                  <span className="display max-w-full truncate text-lg sm:text-[22px]">{b.name}</span>
                </button>
              ))}
            </div>
          )}
          <Input
            label="Smartcard / IUC number"
            mono
            inputMode="numeric"
            maxLength={16}
            value={smartCard}
            onChange={(e) => {
              setSmartCard(e.target.value.replace(/\D/g, "").slice(0, 16));
              purchase.setError(null);
            }}
            placeholder="7029608802"
            className="h-14! text-xl! font-bold"
          />
          {customerName ? (
            <VerifiedName
              label="Verified subscriber"
              name={customerName}
              reference={`${biller?.name} · ${smartCardClean}`}
            />
          ) : (
            <>
              <Button variant="secondary" size="lg" fullWidth onClick={validateIUC} loading={validating}>
                {validating ? "Validating…" : "Validate smartcard"}
              </Button>
              <FormError message={blockError} />
            </>
          )}
        </FormBlock>

        <FormBlock title="Package" aside={<span className="text-xs font-semibold text-ink/65">{biller?.name}</span>}>
          {biller?.packages.length ? (
            <PlanGrid
              key={biller.code}
              arriving={arriving}
              label={`${biller.name} packages`}
              compactTitle
              value={pkg?.code ?? ""}
              items={biller.packages.map((p) => ({
                id: p.code,
                title: p.name,
                price: formatPrice(p.price),
              }))}
              onSelect={setPackageCode}
            />
          ) : (
            <p className="rounded-[18px] bg-well px-4 py-6 text-sm font-semibold text-ink/72">
              No packages to show.
            </p>
          )}
        </FormBlock>
      </CheckoutLayout>

      <ConfirmPurchaseSheet
        {...purchase.sheet}
        what={[biller?.name, pkg?.name].filter(Boolean).join(" ") || "Cable TV"}
        to={customerName || undefined}
        rows={[{ label: "Smartcard / IUC", value: smartCardClean, mono: true }]}
        delivered={
          order && (
            <ReceiptCard
              orderRef={order.orderRef}
              service="CABLE"
              status={order.status}
              issuedAt={order.deliveredAt}
              amount={order.amount}
              faceValue={faceValueOf(order.meta)}
              smartCardNumber={smartCardClean}
              customerName={customerName}
              planName={[biller?.name, pkg?.name].filter(Boolean).join(" · ")}
              celebrate
              onClose={() => router.push(`/history/${order.orderRef}`)}
            />
          )
        }
      />
    </>
  );
}
