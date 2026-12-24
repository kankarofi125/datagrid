"use client";

import { useRef } from "react";
import Link from "next/link";
import { Sheet } from "@/components/ui/Sheet";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Squares } from "@/components/ui/Squares";
import { PinEntry } from "@/components/buy/PinEntry";
import { StatusTrail } from "@/components/buy/StatusTrail";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import type { PinProblem } from "@/lib/pin-feedback";
import { purchaseError } from "@/lib/receipt-text";
import type { PurchaseStatus } from "@/hooks/usePurchase";

type Row = { label: string; value: string; mono?: boolean };

export function ConfirmPurchaseSheet({
  open,
  onClose,
  title,
  what,
  to,
  rows,
  amount,
  balanceAfter,
  pin,
  onPinChange,
  onPinDeniedReset,
  status,
  trail,
  error,
  pinProblem,
  canRetry = true,
  notice,
  pending,
  onConfirm,
  delivered,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  /** What is being paid for. */
  what: string;
  /** Who receives it. */
  to?: string;
  rows: Row[];
  amount: number;
  balanceAfter?: number | null;
  pin: string;
  onPinChange: (v: string) => void;
  onPinDeniedReset?: () => void;
  status: PurchaseStatus;
  trail: { at: string; status: string; note?: string }[];
  error: string | null;
  /** Set when the order was refused because of the PIN: the sheet stays on the PIN step. */
  pinProblem: PinProblem | null;
  /** False when trying again would get the same answer. */
  canRetry?: boolean;
  /** Something to read before entering the PIN, such as a new price. */
  notice?: string | null;
  pending: boolean;
  /** Called with the completed 4-digit PIN (auto-submit on last digit). */
  onConfirm: (pin: string) => void;
  delivered?: React.ReactNode;
}) {
  const failed = status === "failed" && !pinProblem;
  const submitted = status === "delivered";
  const submittingRef = useRef(false);

  function handleComplete(fullPin: string) {
    if (
      submittingRef.current ||
      pending ||
      status === "processing" ||
      status === "delivered"
    ) {
      return;
    }
    submittingRef.current = true;
    onConfirm(fullPin);
    // Allow retry after wrong PIN / failure once pad is cleared.
    window.setTimeout(() => {
      submittingRef.current = false;
    }, 800);
  }

  return (
    <Sheet
      open={open}
      onClose={() => status !== "processing" && onClose()}
      title={submitted ? "Receipt" : failed ? title || "Payment" : title || "Confirm payment"}
      // The receipt gets the full width, so its barcode is easy to scan.
      className={submitted ? undefined : "lg:max-w-md"}
    >
      {submitted ? (
        <div className="space-y-2.5">
          {delivered || (
            <ResultPanel
              tone="pending"
              heading="Order submitted"
              amount={amount}
              message="Your order was accepted. Check Activity for its status."
            >
              <Link href="/history" className="text-sm font-semibold text-brand underline">
                View activity
              </Link>
            </ResultPanel>
          )}
          <Button variant="ghost" fullWidth size="lg" onClick={onClose}>
            <Icon name="repeat" size={18} />
            Buy again
          </Button>
        </div>
      ) : status === "unconfirmed" ? (
        <ResultPanel
          tone="pending"
          heading="No answer yet"
          amount={amount}
          message="We could not confirm this payment yet. Press Try again: you will not pay twice. If you leave this page, check Activity before buying again."
        >
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <ButtonLink href="/history" variant="ghost" size="lg">
              Check activity
            </ButtonLink>
            <Button variant="secondary" size="lg" onClick={onPinDeniedReset}>
              Try again
            </Button>
          </div>
        </ResultPanel>
      ) : failed ? (
        <ResultPanel
          tone="failed"
          heading="Payment failed"
          amount={amount}
          message={purchaseError(error, trail)}
        >
          {trail.some((step) => step.status === "REFUNDED") && (
            <p className="flex items-center justify-center gap-2 rounded-control bg-success-soft px-3 py-2.5 text-[13px] font-semibold text-success">
              <Icon name="check-circle" size={16} />
              The money is back in your wallet.
            </p>
          )}
          {trail.some((step) => step.status === "FAILED" || step.status === "REFUNDED") && (
            <div className="text-left">
              <StatusTrail steps={trail} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <Button
              variant="ghost"
              size="lg"
              onClick={onClose}
              className={!canRetry ? "col-span-2" : undefined}
            >
              Close
            </Button>
            {canRetry && (
              <Button
                variant="secondary"
                size="lg"
                onClick={() => {
                  onPinChange("");
                  onPinDeniedReset?.();
                }}
              >
                Try again
              </Button>
            )}
          </div>
          <Link href="/history" className="inline-flex min-h-11 items-center text-[13px] font-semibold text-brand hover:underline">
            View activity
          </Link>
        </ResultPanel>
      ) : (
        <div className="space-y-3 [@media(max-height:700px)]:space-y-1.5">
          <div>
            <p className="num display text-[40px] leading-none text-ink [@media(max-height:700px)]:text-[30px]">
              {formatNaira(amount)}
            </p>
            <p className="mt-2 text-[15px] font-bold text-ink [@media(max-height:700px)]:mt-1">{what}</p>
            {to && <p className="num mt-0.5 text-sm text-ink/72">to {to}</p>}
          </div>
          {notice && (
            <p
              role="alert"
              className="rise flex items-start gap-2 rounded-control bg-warning-soft px-3.5 py-3 text-[13px] font-semibold text-warning"
            >
              <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
              <span className="num min-w-0">{notice}</span>
            </p>
          )}
          <dl className="rise-group rounded-[18px] bg-well px-3.5 py-1.5 text-[13px] [@media(max-height:700px)]:py-1 [@media(max-height:700px)]:[&>div]:py-0">
            {rows.map((r) => (
              <div key={r.label} className="flex justify-between gap-3 py-1">
                <dt className="shrink-0 text-ink/65">{r.label}</dt>
                <dd className={cn("min-w-0 break-words text-right font-semibold text-ink", r.mono && "num")}>
                  {r.value}
                </dd>
              </div>
            ))}
            {balanceAfter != null && (
              <div className="flex justify-between gap-3 py-1">
                <dt className="text-ink/65">Balance after</dt>
                <dd className="num font-semibold text-ink">{formatNaira(balanceAfter)}</dd>
              </div>
            )}
          </dl>
          {status === "processing" && (
            <div className="rise flex items-center gap-3 rounded-[18px] bg-info-soft px-4 py-3 text-info">
              <Squares busy className="text-2xl" />
              <p className="text-sm font-bold">Processing your payment…</p>
            </div>
          )}
          <PinEntry
            value={pin}
            onChange={onPinChange}
            onComplete={handleComplete}
            disabled={pending || status === "processing"}
            hint={
              status === "processing"
                ? "Keep this open."
                : "Enter your 4-digit PIN. Payment starts on the last digit."
            }
            problem={pinProblem}
            onResetDone={() => onPinDeniedReset?.()}
          />
        </div>
      )}
    </Sheet>
  );
}

function ResultPanel({
  tone,
  heading,
  amount,
  message,
  children,
}: {
  tone: "failed" | "pending";
  heading: string;
  amount: number;
  message: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rise-group space-y-3 text-center">
      <div
        role={tone === "failed" ? "alert" : "status"}
        className={cn("rounded-card px-4 py-6", tone === "failed" ? "bg-danger-soft" : "bg-info-soft")}
      >
        <span
          className={cn(
            "pop mx-auto grid h-14 w-14 place-items-center rounded-[16px]",
            tone === "failed" ? "bg-danger text-card" : "bg-info text-card"
          )}
        >
          <Icon name={tone === "failed" ? "x" : "clock"} size={28} strokeWidth={2.4} />
        </span>
        <h3 className={cn("display mt-3 text-2xl", tone === "failed" ? "text-danger" : "text-info")}>{heading}</h3>
        <p className="num display mt-2 text-[34px] text-ink">{formatNaira(amount)}</p>
        <p className="mx-auto mt-2 max-w-xs text-sm text-ink">{message}</p>
      </div>
      {children}
    </div>
  );
}
