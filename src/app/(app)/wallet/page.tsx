"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { Sheet } from "@/components/ui/Sheet";
import { MobileOnly, DesktopOnly, PageHeader } from "@/components/layout/Responsive";
import { MotionMobileHeader } from "@/components/motion/PageChrome";
import { Reveal } from "@/components/motion/Reveal";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { BalanceEyeButton } from "@/components/ui/BalanceEyeToggle";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { PinPad } from "@/components/buy/PinPad";
import { isPinDenied } from "@/lib/pin-feedback";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { ReceiptCard } from "@/components/buy/ReceiptCard";

type LedgerRow = {
  id: string;
  direction: string;
  amount: number;
  balanceAfter: number;
  memo: string | null;
  createdAt: string;
};

type WalletReceipt = {
  orderRef: string;
  service: string;
  amount: number;
  phone?: string;
  planName: string;
};

type RecipientLookupState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "found"; name: string; hasName: boolean; phone: string }
  | { status: "error"; error: string };

function recipientInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DG";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function makeClientTransferKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `xfer-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const QUICK_FUND = [1000, 2000, 5000, 10000, 20000];
const QUICK_SEND = [500, 1000, 2000, 5000];

export default function WalletPage() {
  const { runBlocking } = useBlockingLoader();
  const [balance, setBalance] = useState(0);
  const [commission, setCommission] = useState(0);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [ledgerFilter, setLedgerFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL");
  const { hidden } = useBalanceHidden();
  const [amount, setAmount] = useState("2000");
  const [open, setOpen] = useState(false);
  const [xferOpen, setXferOpen] = useState(false);
  const [xferStep, setXferStep] = useState<"details" | "confirm">("details");
  const [xferPhone, setXferPhone] = useState("");
  const [xferAmount, setXferAmount] = useState("500");
  const [xferPin, setXferPin] = useState("");
  const [xferIdemKey, setXferIdemKey] = useState("");
  const [xferFormError, setXferFormError] = useState<string | null>(null);
  const [lookupCache, setLookupCache] = useState<{
    phone: string;
    state: Exclude<RecipientLookupState, { status: "idle" | "loading" }>;
  } | null>(null);
  const [payoutPin, setPayoutPin] = useState("");
  const [payoutOpen, setPayoutOpen] = useState(false);
  const [xferError, setXferError] = useState<string | null>(null);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [fundReceipt, setFundReceipt] = useState<WalletReceipt | null>(null);
  const [transferReceipt, setTransferReceipt] = useState<WalletReceipt | null>(null);
  const [payoutReceipt, setPayoutReceipt] = useState<WalletReceipt | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pending, start] = useTransition();
  const xferConfirmHeadingRef = useRef<HTMLDivElement>(null);
  const xferSubmittingRef = useRef(false);

  const refresh = useCallback((isInitial = false) => {
    if (isInitial) setLoading(true);
    setLoadError(false);
    return fetch("/api/wallet")
      .then((r) => {
        if (!r.ok) throw new Error("Unable to load wallet");
        return r.json();
      })
      .then((d) => {
        if (d.balance != null) setBalance(d.balance);
        if (d.commissionBalance != null) setCommission(d.commissionBalance);
        if (d.ledger) setLedger(d.ledger);
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void refresh(true);
      const params = new URLSearchParams(window.location.search);
      const action = params.get("action");
      if (action === "fund" || action === "send") {
        if (action === "fund") setOpen(true);
        if (action === "send") setXferOpen(true);
        const url = new URL(window.location.href);
        url.searchParams.delete("action");
        window.history.replaceState({}, "", url.pathname + url.search);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [refresh]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const monnifyRef = params.get("monnifyRef") || params.get("paymentReference");
    if (!monnifyRef) return;
    void (async () => {
      setMsg("Confirming Monnify payment…");
      try {
        const res = await fetch(
          `/api/wallet/fund/verify?reference=${encodeURIComponent(monnifyRef)}`
        );
        const data = await res.json();
        if (data.ok) {
          setMsg("Wallet funded via Monnify.");
          if (data.orderRef) {
            setFundReceipt({
              orderRef: data.orderRef,
              service: "WALLET_FUND",
              amount: Number(data.amount ?? 0),
              planName: "Monnify funding",
            });
            setOpen(true);
          }
          await refresh();
        } else if (data.pending) {
          setMsg("Payment still pending. If you paid, wait a moment and refresh.");
        } else {
          setMsg(data.error || "Could not confirm payment");
        }
      } catch {
        setMsg("Could not confirm Monnify payment");
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("monnifyRef");
      url.searchParams.delete("paymentReference");
      window.history.replaceState({}, "", url.pathname + url.search);
    })();
  }, [refresh]);

  function fund() {
    start(async () => {
      await runBlocking(async () => {
        setMsg(null);
        setFundReceipt(null);
        const res = await fetch("/api/wallet/fund", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: Number(amount),
            method: "monnify_checkout",
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setMsg(data.error || "Failed");
          return;
        }
        if (data.authorization_url) {
          window.location.href = data.authorization_url as string;
          return;
        }
        setMsg(data.error || "Monnify did not return a checkout link");
      });
    });
  }

  const xferDigits = xferPhone.replace(/\D/g, "");
  const recipientLookup: RecipientLookupState =
    xferDigits.length < 11
      ? { status: "idle" }
      : lookupCache?.phone === xferDigits
        ? lookupCache.state
        : { status: "loading" };

  // Auto-lookup recipient name once an 11-digit Nigerian number is entered.
  useEffect(() => {
    if (!xferOpen || xferDigits.length < 11) return;
    if (lookupCache?.phone === xferDigits) return;

    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/wallet/transfer/lookup?phone=${encodeURIComponent(xferDigits)}`,
          { signal: ctrl.signal }
        );
        const data = await res.json().catch(() => ({}));
        if (ctrl.signal.aborted) return;
        if (!res.ok || !data.recipient) {
          setLookupCache({
            phone: xferDigits,
            state: {
              status: "error",
              error: data.error || "Could not find DataGrid account.",
            },
          });
          return;
        }
        setLookupCache({
          phone: xferDigits,
          state: {
            status: "found",
            name: String(data.recipient.name || "DataGrid User"),
            hasName: Boolean(data.recipient.hasName),
            phone: String(data.recipient.phone || xferDigits),
          },
        });
      } catch {
        if (ctrl.signal.aborted) return;
        setLookupCache({
          phone: xferDigits,
          state: {
            status: "error",
            error: "Could not verify recipient. Check your connection.",
          },
        });
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [xferOpen, xferDigits, lookupCache?.phone]);

  const closeTransferSheet = useCallback(() => {
    setXferOpen(false);
    setTransferReceipt(null);
    setXferStep("details");
    setXferPin("");
    setXferError(null);
    setXferFormError(null);
    setXferIdemKey("");
  }, []);

  const closeFundSheet = useCallback(() => {
    setOpen(false);
    setFundReceipt(null);
  }, []);

  const closePayoutSheet = useCallback(() => {
    setPayoutOpen(false);
    setPayoutReceipt(null);
    setPayoutPin("");
    setPayoutError(null);
  }, []);

  function proceedToTransferConfirm(e: React.FormEvent) {
    e.preventDefault();
    setXferFormError(null);
    setXferError(null);

    const digits = xferPhone.replace(/\D/g, "");
    if (digits.length !== 11) {
      setXferFormError("Enter a valid 11-digit recipient phone number.");
      return;
    }
    if (recipientLookup.status === "loading") {
      setXferFormError("Verifying recipient account — wait a moment.");
      return;
    }
    if (recipientLookup.status === "error") {
      setXferFormError(recipientLookup.error);
      return;
    }
    if (recipientLookup.status !== "found") {
      setXferFormError("Confirm recipient account before continuing.");
      return;
    }

    const amt = Number(xferAmount);
    if (!Number.isFinite(amt) || amt < 50) {
      setXferFormError("Enter a transfer amount of at least ₦50.");
      return;
    }
    if (amt > balance) {
      setXferFormError(
        `Insufficient wallet balance (${formatNaira(balance, { compact: true })} available).`
      );
      return;
    }

    // Dismiss the mobile OS keyboard before switching to the on-screen PIN pad.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setXferPin("");
    setXferIdemKey(makeClientTransferKey());
    setXferStep("confirm");
    window.requestAnimationFrame(() => {
      xferConfirmHeadingRef.current?.focus({ preventScroll: true });
    });
  }

  function transfer(pinCode?: string) {
    const code = pinCode ?? xferPin;
    if (code.length < 4 || xferSubmittingRef.current || pending) return;
    xferSubmittingRef.current = true;
    if (pinCode) setXferPin(pinCode);
    start(async () => {
      try {
        await runBlocking(async () => {
          setMsg(null);
          setXferError(null);
          setTransferReceipt(null);
          const res = await fetch("/api/wallet/transfer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              phone: xferPhone,
              amount: Number(xferAmount),
              pin: code,
              idempotencyKey: xferIdemKey || undefined,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            setXferError(data.error || "Transfer failed");
            return;
          }
          const verifiedName =
            data.recipientName ||
            (recipientLookup.status === "found" && recipientLookup.hasName
              ? recipientLookup.name
              : null);
          const recipientLabel = verifiedName
            ? `${verifiedName} (${data.recipient})`
            : data.recipient;
          setBalance(data.balance);
          setMsg(`Sent ${formatNaira(Number(xferAmount))} to ${recipientLabel}`);
          setTransferReceipt({
            orderRef: data.orderRef,
            service: "WALLET_TRANSFER",
            amount: Number(xferAmount),
            phone: data.recipient,
            planName: verifiedName
              ? `Transfer to ${verifiedName}`
              : `Transfer to ${data.recipient}`,
          });
          setXferPin("");
          setXferPhone("");
          setXferAmount("500");
          setXferStep("details");
          setLookupCache(null);
          await refresh();
        });
      } finally {
        window.setTimeout(() => {
          xferSubmittingRef.current = false;
        }, 600);
      }
    });
  }

  function payoutCommission(pinCode?: string) {
    const code = pinCode ?? payoutPin;
    if (code.length < 4) return;
    if (pinCode) setPayoutPin(pinCode);
    start(async () => {
      await runBlocking(async () => {
        setMsg(null);
        setPayoutError(null);
        setPayoutReceipt(null);
        const res = await fetch("/api/wallet/commission/payout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: code }),
        });
        const data = await res.json();
        if (!res.ok) {
          setPayoutError(data.error || "Payout failed");
          return;
        }
        setBalance(data.balance);
        setMsg(`Moved ${formatNaira(data.amount)} commission → main`);
        setPayoutReceipt({
          orderRef: data.orderRef,
          service: "COMMISSION_PAYOUT",
          amount: data.amount,
          planName: "Commission to main wallet",
        });
        setPayoutPin("");
        await refresh();
      });
    });
  }

  const transferPinDenied = isPinDenied(xferError);
  const payoutPinDenied = isPinDenied(payoutError);

  const fundSheet = (
    <Sheet
      open={open}
      onClose={closeFundSheet}
      title={fundReceipt ? "RECEIPT" : "FUND WALLET"}
    >
      {fundReceipt ? (
        <ReceiptCard
          {...fundReceipt}
          celebrate
          onClose={closeFundSheet}
        />
      ) : (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          fund();
        }}
      >
      <Input
        name="fundAmount"
        label="Amount (min ₦100)"
        mono
        type="text"
        inputMode="numeric"
        enterKeyHint="done"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
      />
      <div className="mt-3 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
        {QUICK_FUND.map((preset) => {
          const active = Number(amount) === preset;
          return (
            <button
              key={preset}
              type="button"
              aria-pressed={active}
              onClick={() => setAmount(String(preset))}
              className={cn(
                "pressable font-mono-num min-h-10 rounded-xl border px-3 py-2 text-xs font-semibold transition",
                active
                  ? "border-green bg-green text-white shadow-[0_6px_14px_-8px_rgba(22,134,83,.85)]"
                  : "border-line bg-white text-ink/78 hover:border-green/45"
              )}
            >
              {formatNaira(preset, { compact: true })}
            </button>
          );
        })}
      </div>
      <Button type="submit" className="mt-4" fullWidth size="lg" disabled={pending}>
        Pay {Number(amount) >= 100 ? formatNaira(Number(amount), { compact: true }) : ""} with Monnify
      </Button>
      <p className="font-mono-num mt-3 text-center text-[10px] text-ink/40">
        CARD OR BANK TRANSFER · ONE PAYMENT AT A TIME
      </p>
      </form>
      )}
    </Sheet>
  );

  const parsedXferAmount = Number(xferAmount) || 0;
  const xferBalanceAfter = Math.max(0, balance - parsedXferAmount);

  const xferSheet = (
    <Sheet
      open={xferOpen}
      onClose={closeTransferSheet}
      title={
        transferReceipt
          ? "RECEIPT"
          : xferStep === "confirm"
            ? "CONFIRM TRANSFER"
            : "SEND MONEY"
      }
    >
      {transferReceipt ? (
        <ReceiptCard
          {...transferReceipt}
          celebrate
          onClose={closeTransferSheet}
        />
      ) : xferStep === "details" ? (
        <form onSubmit={proceedToTransferConfirm} className="space-y-4" noValidate>
          <div className="flex items-center justify-between text-[11px]">
            <span
              aria-current="step"
              className="font-mono-num font-semibold uppercase tracking-widest text-green"
            >
              Step 1 of 2 · Recipient &amp; amount
            </span>
            <span className="font-mono-num text-ink/50">
              Bal {formatNaira(balance, { compact: true })}
            </span>
          </div>

          <div className="space-y-2">
            <PhoneInput
              name="recipientPhone"
              label="Recipient phone"
              placeholder="0803 123 4567"
              enterKeyHint="next"
              value={xferPhone}
              onChange={(val) => {
                setXferPhone(val);
                if (xferFormError) setXferFormError(null);
              }}
            />

            <div aria-live="polite" className="min-h-6">
              {recipientLookup.status === "loading" && (
                <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-xs text-ink/65">
                  <span
                    className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-green/25 border-t-green"
                    aria-hidden
                  />
                  <span>Checking DataGrid account…</span>
                </div>
              )}

              {recipientLookup.status === "found" && (
                <div className="flex items-center gap-3 rounded-xl border border-green/30 bg-green/[0.07] px-3 py-2.5">
                  <span
                    aria-hidden
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green text-xs font-bold text-white"
                  >
                    {recipientInitials(recipientLookup.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {recipientLookup.name}
                    </p>
                    <p className="font-mono-num text-[11px] text-green-deep/80">
                      Verified DataGrid account · {recipientLookup.phone}
                    </p>
                  </div>
                  <span
                    aria-hidden
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green/15 text-xs font-bold text-green"
                  >
                    ✓
                  </span>
                </div>
              )}

              {recipientLookup.status === "error" && (
                <p
                  role="alert"
                  className="rounded-xl border border-danger/25 bg-danger/[0.06] px-3 py-2 text-xs font-medium text-danger"
                >
                  {recipientLookup.error}
                </p>
              )}
            </div>
          </div>

          <div>
            <Input
              name="transferAmount"
              label="Amount (min ₦50)"
              mono
              type="text"
              inputMode="numeric"
              enterKeyHint="done"
              placeholder="500"
              value={xferAmount}
              onChange={(e) => {
                setXferAmount(e.target.value.replace(/\D/g, ""));
                if (xferFormError) setXferFormError(null);
              }}
            />
            <div className="mt-2.5 grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
              {QUICK_SEND.map((preset) => {
                const active = parsedXferAmount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setXferAmount(String(preset));
                      if (xferFormError) setXferFormError(null);
                    }}
                    className={cn(
                      "pressable font-mono-num min-h-10 rounded-xl border px-2.5 py-2 text-xs font-semibold transition",
                      active
                        ? "border-green bg-green text-white shadow-[0_6px_14px_-8px_rgba(22,134,83,.85)]"
                        : "border-line bg-white text-ink/78 hover:border-green/45"
                    )}
                  >
                    {formatNaira(preset, { compact: true })}
                  </button>
                );
              })}
            </div>
          </div>

          {xferFormError && (
            <p role="alert" className="text-xs font-medium text-danger">
              {xferFormError}
            </p>
          )}

          <Button
            type="submit"
            fullWidth
            size="lg"
            disabled={pending || recipientLookup.status === "loading"}
          >
            {recipientLookup.status === "found" && parsedXferAmount >= 50
              ? `Continue · Send ${formatNaira(parsedXferAmount, { compact: true })}`
              : "Continue to confirm"}
          </Button>
        </form>
      ) : (
        <div className="space-y-4">
          <div
            ref={xferConfirmHeadingRef}
            tabIndex={-1}
            className="flex items-center justify-between gap-2 focus:outline-none"
          >
            <span
              aria-current="step"
              className="font-mono-num text-[11px] font-semibold uppercase tracking-widest text-green"
            >
              Step 2 of 2 · Confirm &amp; PIN
            </span>
            <button
              type="button"
              onClick={() => {
                setXferStep("details");
                setXferPin("");
                setXferError(null);
              }}
              disabled={pending}
              className="pressable inline-flex min-h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-xs font-semibold text-ink/75 transition hover:border-ink/25 hover:text-ink disabled:opacity-50"
            >
              ← Edit details
            </button>
          </div>

          <dl className="rounded-2xl border border-line bg-white px-3.5 py-1 text-sm">
            <div className="flex items-center justify-between gap-3 border-b border-line/70 py-2.5">
              <dt className="text-ink/55">Recipient</dt>
              <dd className="text-right">
                <span className="block font-semibold text-ink">
                  {recipientLookup.status === "found"
                    ? recipientLookup.name
                    : "DataGrid User"}
                </span>
                <span className="font-mono-num text-xs text-ink/55">
                  {recipientLookup.status === "found"
                    ? recipientLookup.phone
                    : xferPhone}
                </span>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line/70 py-2.5">
              <dt className="text-ink/55">Amount</dt>
              <dd className="font-mono-num text-lg font-bold text-green">
                {formatNaira(parsedXferAmount)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-ink/55">Balance after</dt>
              <dd className="font-mono-num font-medium text-ink">
                {formatNaira(xferBalanceAfter)}
              </dd>
            </div>
          </dl>

          <div>
            <p className="mb-2 text-center text-xs font-medium text-ink/55">
              Enter your 4-digit PIN — transfer starts automatically
            </p>
            <PinPad
              value={xferPin}
              onChange={setXferPin}
              onDeniedReset={() => setXferError(null)}
              onComplete={(full) => transfer(full)}
              disabled={pending}
              denied={transferPinDenied}
            />
            {xferError && !transferPinDenied && (
              <p
                className="mt-2 text-center text-xs font-medium text-danger"
                role="alert"
              >
                {xferError}
              </p>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );

  const payoutSheet = (
    <Sheet
      open={payoutOpen}
      onClose={closePayoutSheet}
      title={payoutReceipt ? "RECEIPT" : "COMMISSION → MAIN"}
    >
      {payoutReceipt ? (
        <ReceiptCard
          {...payoutReceipt}
          celebrate
          onClose={closePayoutSheet}
        />
      ) : (
      <>
      <p className="mb-3 text-sm text-ink/65">
        Available:{" "}
        <span className="font-mono-num font-semibold text-amber">
          {formatNaira(commission)}
        </span>
      </p>
      <p className="mb-2 text-center text-xs font-medium text-ink/55">
        Enter your transaction PIN — payout starts automatically
      </p>
      <PinPad
        value={payoutPin}
        onChange={setPayoutPin}
        onDeniedReset={() => setPayoutError(null)}
        onComplete={(full) => {
          if (commission < 1) {
            setPayoutError("No commission available");
            return;
          }
          payoutCommission(full);
        }}
        disabled={pending}
        denied={payoutPinDenied}
      />
      {payoutError && !payoutPinDenied && (
        <p className="mt-2 text-center text-xs font-medium text-danger" role="alert">
          {payoutError}
        </p>
      )}
      </>
      )}
    </Sheet>
  );

  if (loading) {
    return <SkeletonPage variant="wallet" />;
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Your wallet is temporarily unavailable"
        message="Your balance is safe. Check your connection and try again."
        onRetry={() => void refresh(true)}
      />
    );
  }

  const filteredLedger =
    ledgerFilter === "ALL"
      ? ledger
      : ledger.filter((l) => l.direction === ledgerFilter);

  const ledgerList = (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-mono-num text-[11px] font-semibold tracking-widest text-ink/55">
          LEDGER · {filteredLedger.length}
        </h2>
        <div
          className="inline-flex rounded-xl border border-line bg-white p-0.5"
          role="group"
          aria-label="Filter ledger movements"
        >
          {(["ALL", "CREDIT", "DEBIT"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setLedgerFilter(tab)}
              aria-pressed={ledgerFilter === tab}
              className={cn(
                "min-h-8 rounded-lg px-3 py-1 font-mono-num text-[11px] font-semibold uppercase tracking-wider transition",
                ledgerFilter === tab
                  ? "bg-green-deep text-paper"
                  : "text-ink/60 hover:text-ink"
              )}
            >
              {tab === "ALL" ? "All" : tab === "CREDIT" ? "Credits" : "Debits"}
            </button>
          ))}
        </div>
      </div>
      {filteredLedger.length === 0 ? (
        <div className="surface px-4 py-8 text-center">
          <p className="text-sm text-ink/55">
            {ledger.length === 0
              ? "No movements yet. Fund your wallet to get started."
              : `No ${ledgerFilter.toLowerCase()} entries found.`}
          </p>
        </div>
      ) : (
        <ul className="surface divide-y divide-line overflow-hidden">
          {filteredLedger.map((l) => {
            const isCredit = l.direction === "CREDIT";
            return (
              <li
                key={l.id}
                className="flex items-center justify-between gap-3 px-3.5 py-3 text-sm transition hover:bg-paper/60 lg:px-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono-num text-sm font-bold",
                      isCredit
                        ? "bg-green/10 text-green"
                        : "bg-ink/[0.06] text-ink/65"
                    )}
                    aria-hidden
                  >
                    {isCredit ? "↓" : "↑"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {l.memo || l.direction}
                    </p>
                    <p className="font-mono-num mt-0.5 text-[10px] text-ink/50">
                      {formatNigeriaDateTime(l.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p
                    className={cn(
                      "font-mono-num font-semibold tabular-nums",
                      isCredit ? "text-green" : "text-ink"
                    )}
                  >
                    {isCredit ? "+" : "−"}
                    {formatNaira(l.amount, { compact: true })}
                  </p>
                  <p className="font-mono-num text-[10px] text-ink/45 tabular-nums">
                    Bal {formatNaira(l.balanceAfter, { compact: true })}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <>
      <MobileOnly>
        <div className="space-y-4 px-3.5 pb-6 pt-4 sm:px-5">
          <MotionMobileHeader kicker="Treasury" title="WALLET." />
          <Reveal delay={70}>
            <div className="wallet-card overflow-hidden rounded-[18px] border border-white/10 p-3.5 text-paper">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono-num text-[9px] font-semibold uppercase tracking-[0.15em] text-amber">
                    Available balance
                  </p>
                  <BalanceAmount
                    amount={balance}
                    hidden={hidden}
                    variant="card"
                    className="mt-1 text-[1.5rem] text-paper"
                  />
                </div>
                <BalanceEyeButton className="h-9 w-9 border-white/15 bg-white/[0.08] text-paper/85 hover:bg-white/[0.14]" />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  className="pressable flex h-9 items-center justify-center gap-1.5 rounded-xl bg-amber px-3 text-xs font-bold text-[#2c1b02] shadow-[0_10px_20px_-12px_rgba(242,166,61,.95)]"
                >
                  <span className="text-sm font-normal leading-none" aria-hidden>+</span>
                  Fund wallet
                </button>
                <button
                  type="button"
                  onClick={() => setXferOpen(true)}
                  className="pressable flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/16 bg-white/[0.09] px-3 text-xs font-semibold text-paper transition hover:bg-white/[0.15]"
                >
                  Send money
                  <span aria-hidden>↗</span>
                </button>
              </div>

              {commission > 0 && (
                <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-white/10 pt-2.5">
                  <div>
                    <p className="font-mono-num text-[9px] uppercase tracking-wider text-paper/60">
                      Commission ready
                    </p>
                    <p className="font-mono-num text-xs font-semibold text-amber">
                      {formatNaira(commission)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayoutOpen(true)}
                    className="pressable h-8 rounded-lg border border-amber/40 bg-amber/15 px-2.5 text-xs font-semibold text-amber"
                  >
                    Payout →
                  </button>
                </div>
              )}
            </div>
          </Reveal>

          {msg && (
            <p
              className="rounded-xl border border-green/20 bg-green/[0.07] px-3.5 py-2.5 text-sm font-medium text-green"
              role="status"
            >
              {msg}
            </p>
          )}

          <Reveal delay={140}>
            <div className="surface p-4">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/55">
                Airtime → Cash
              </p>
              <AirtimeToCashPreview />
            </div>
          </Reveal>
          <Reveal delay={200}>{ledgerList}</Reveal>
        </div>
      </MobileOnly>

      <DesktopOnly>
        <div className="px-8 py-7">
          <PageHeader
            kicker="TREASURY"
            title="WALLET."
            description="Fund with Monnify. Send money to other DataGrid users."
          />

          <div className="grid items-start gap-6 xl:grid-cols-12">
            <div className="space-y-4 xl:col-span-4">
              <Reveal delay={80}>
                <div className="wallet-card overflow-hidden rounded-[20px] p-4 text-paper">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-amber">
                        Available balance
                      </p>
                      <BalanceAmount
                        amount={balance}
                        hidden={hidden}
                        variant="card"
                        className="mt-1.5 text-[1.75rem] text-paper"
                      />
                    </div>
                    <BalanceEyeButton className="h-9 w-9 border-white/15 bg-white/[0.08] text-paper/80 hover:bg-white/[0.14]" />
                  </div>
                  <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-white/10 pt-3">
                    <Button variant="amber" size="sm" onClick={() => setOpen(true)}>
                      + Fund wallet
                    </Button>
                    <button
                      type="button"
                      onClick={() => setXferOpen(true)}
                      className="pressable flex h-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.08] text-xs font-semibold text-paper transition hover:bg-white/[0.14]"
                    >
                      Send money
                    </button>
                  </div>
                </div>
              </Reveal>
              {commission > 0 && (
                <Reveal delay={120}>
                  <div className="surface flex items-center justify-between gap-4 p-5">
                    <div>
                      <p className="font-mono-num text-[10px] tracking-widest text-ink/45">
                        COMMISSION READY
                      </p>
                      <p className="font-mono-num mt-1 text-lg font-semibold text-green">
                        {formatNaira(commission)}
                      </p>
                    </div>
                    <Button size="sm" variant="amber" onClick={() => setPayoutOpen(true)}>
                      Payout
                    </Button>
                  </div>
                </Reveal>
              )}
              <Reveal delay={commission > 0 ? 180 : 120}>
              <div className="surface p-6">
                <p className="font-mono-num text-[10px] tracking-widest text-ink/45">
                  AIRTIME → CASH
                </p>
                <AirtimeToCashPreview />
              </div>
              </Reveal>
              {msg && (
                <p className="text-sm text-green" role="status">
                  {msg}
                </p>
              )}
            </div>
            <Reveal delay={160} className="xl:col-span-8">{ledgerList}</Reveal>
          </div>
        </div>
      </DesktopOnly>
      {fundSheet}
      {xferSheet}
      {payoutSheet}
    </>
  );
}

function AirtimeToCashPreview() {
  const [send, setSend] = useState(5000);
  const rate = 0.75;
  const get = Math.floor(send * rate);
  return (
    <div className="mt-3">
      <label className="block text-sm text-ink/65">
        <span className="text-inherit">Send ₦</span>
        <input
          type="number"
          className="font-mono-num ml-1 w-24 rounded border border-line bg-paper px-2 py-1 text-ink"
          value={send}
          onChange={(e) => setSend(Number(e.target.value) || 0)}
        />{" "}
        MTN
      </label>
      <p className="font-mono-num mt-2 text-lg font-semibold text-green">
        → get {formatNaira(get)} @ 75%
      </p>
      <p className="mt-1 text-xs text-ink/50">Indicative rate · Airtime-to-cash settlement coming soon.</p>
    </div>
  );
}
