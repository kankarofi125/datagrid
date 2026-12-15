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
import {
  DedicatedAccountCard,
  type DedicatedAccountInfo,
} from "@/components/settings/DedicatedAccountCard";
import { useRealtimeStatus } from "@/components/realtime/RealtimeProvider";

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
  const { subscribe } = useRealtimeStatus();
  const [balance, setBalance] = useState(0);
  const [commission, setCommission] = useState(0);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [virtualAccount, setVirtualAccount] =
    useState<DedicatedAccountInfo | null>(null);
  const [profileMeta, setProfileMeta] = useState({ name: "", email: "" });
  const [ledgerFilter, setLedgerFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL");
  const { hidden } = useBalanceHidden();
  const [amount, setAmount] = useState("2000");
  const [fundTab, setFundTab] = useState<"dedicated" | "checkout">("dedicated");
  const [fundError, setFundError] = useState<string | null>(null);
  const [checkoutSession, setCheckoutSession] = useState<{
    reference: string;
    orderRef: string;
    checkoutUrl: string;
    accountNumber: string | null;
    bankName: string;
    amount: number;
  } | null>(null);
  const [checkoutCopied, setCheckoutCopied] = useState(false);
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
        if (d.virtualAccount !== undefined) setVirtualAccount(d.virtualAccount);
        if (d.profile) {
          setProfileMeta({
            name: String(d.profile.name || ""),
            email: String(d.profile.email || ""),
          });
        }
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

  const verifyCheckout = useCallback(
    async (ref: string, showSheetOnSuccess = true) => {
      setFundError(null);
      setMsg("Confirming payment…");
      try {
        const res = await fetch(
          `/api/wallet/fund/verify?reference=${encodeURIComponent(ref)}`
        );
        const data = await res.json().catch(() => ({}));
        if (data.ok) {
          const via = data.provider === "MONNIFY" ? "Monnify" : "Payrant";
          setMsg(`Wallet funded via ${via}.`);
          setCheckoutSession(null);
          if (data.orderRef) {
            setFundReceipt({
              orderRef: data.orderRef,
              service: "WALLET_FUND",
              amount: Number(data.amount ?? 0),
              planName: `${via} funding`,
            });
            if (showSheetOnSuccess) setOpen(true);
          }
          await refresh();
        } else if (data.pending) {
          const note =
            "Payment not confirmed yet. If you just transferred, wait a few seconds and tap Confirm again.";
          setMsg(note);
          setFundError(note);
        } else {
          const err = data.error || "Could not confirm payment";
          setMsg(err);
          setFundError(err);
        }
      } catch {
        const err = "Could not confirm payment. Check your connection.";
        setMsg(err);
        setFundError(err);
      }
    },
    [refresh]
  );

  useEffect(() => {
    return subscribe((evt) => {
      if (evt.type === "wallet:funded" || evt.type === "tx:delivered") {
        void refresh();
        if (evt.type === "wallet:funded") {
          const amt = Number(evt.payload?.amount ?? 0);
          if (amt > 0) {
            setMsg(`Received ${formatNaira(amt)} via Payrant.`);
            setCheckoutSession(null);
          }
        }
      }
    });
  }, [subscribe, refresh]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref =
      params.get("payrantOrder") ||
      params.get("payrantRef") ||
      params.get("monnifyRef") ||
      params.get("paymentReference");
    if (!ref) return;
    void (async () => {
      await verifyCheckout(ref, true);
      const url = new URL(window.location.href);
      url.searchParams.delete("payrantOrder");
      url.searchParams.delete("payrantRef");
      url.searchParams.delete("monnifyRef");
      url.searchParams.delete("paymentReference");
      window.history.replaceState({}, "", url.pathname + url.search);
    })();
  }, [verifyCheckout]);

  function fund() {
    start(async () => {
      await runBlocking(async () => {
        setMsg(null);
        setFundError(null);
        setFundReceipt(null);
        const res = await fetch("/api/wallet/fund", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: Number(amount),
            method: "payrant_checkout",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFundError(data.error || "Could not initialize Payrant checkout");
          return;
        }
        if (data.accountNumber) {
          setCheckoutSession({
            reference: String(data.reference || ""),
            orderRef: String(data.orderRef || ""),
            checkoutUrl: String(data.checkout_url || data.authorization_url || ""),
            accountNumber: String(data.accountNumber),
            bankName: String(data.bankName || "PalmPay"),
            amount: Number(data.amount ?? amount),
          });
          return;
        }
        if (data.authorization_url) {
          window.location.href = data.authorization_url as string;
          return;
        }
        setFundError(data.error || "Payrant did not return payment details");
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
    setFundError(null);
    setCheckoutSession(null);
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
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Funding method"
            className="grid grid-cols-2 gap-1 rounded-[13px] border border-ink/[0.08] bg-[#ebe9e1] p-1"
          >
            {(
              [
                ["dedicated", "Dedicated Account"],
                ["checkout", "Instant Pay (No NIN)"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={fundTab === key}
                onClick={() => {
                  setFundTab(key);
                  setFundError(null);
                }}
                className={cn(
                  "min-h-9 rounded-[10px] px-2.5 text-xs font-semibold transition",
                  fundTab === key
                    ? "bg-[#07291d] text-white shadow-xs"
                    : "text-ink/60 hover:text-ink"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {fundTab === "dedicated" ? (
            <DedicatedAccountCard
              initialAccount={virtualAccount}
              initialName={profileMeta.name}
              initialEmail={profileMeta.email}
              embedded
              onActivated={(va) => {
                setVirtualAccount(va);
                void refresh();
              }}
            />
          ) : checkoutSession ? (
            <div className="space-y-3.5">
              <div className="rounded-[16px] border border-green/20 bg-[#f6f9f7] p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green">
                    One-Time Transfer · {checkoutSession.bankName}
                  </p>
                  <span className="font-num text-sm font-bold text-ink">
                    {formatNaira(checkoutSession.amount)}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-ink/45">
                      Account Number
                    </p>
                    <p className="font-mono-num mt-0.5 text-2xl font-bold tracking-[0.04em] text-ink tabular-nums">
                      {checkoutSession.accountNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!checkoutSession.accountNumber) return;
                      try {
                        await navigator.clipboard.writeText(
                          checkoutSession.accountNumber
                        );
                        setCheckoutCopied(true);
                        window.setTimeout(() => setCheckoutCopied(false), 2000);
                      } catch {
                        /* ignore */
                      }
                    }}
                    className={cn(
                      "pressable min-h-10 rounded-xl px-3.5 text-xs font-semibold transition",
                      checkoutCopied
                        ? "bg-green text-white"
                        : "border border-green/25 bg-white text-green"
                    )}
                  >
                    {checkoutCopied ? "Copied ✓" : "Copy"}
                  </button>
                </div>
                <p className="mt-2.5 text-[11px] leading-relaxed text-ink/58">
                  Transfer exactly{" "}
                  <strong className="text-ink">
                    {formatNaira(checkoutSession.amount)}
                  </strong>{" "}
                  to this one-time {checkoutSession.bankName} account. Your wallet updates
                  automatically once received.
                </p>
              </div>

              {fundError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-amber/30 bg-amber/10 px-3 py-2 text-xs font-medium text-amber-ink"
                >
                  {fundError}
                </p>
              ) : null}

              <div className="space-y-2">
                <Button
                  type="button"
                  fullWidth
                  size="lg"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      await runBlocking(async () => {
                        await verifyCheckout(
                          checkoutSession.reference || checkoutSession.orderRef,
                          true
                        );
                      });
                    })
                  }
                >
                  I&apos;ve sent the transfer — Confirm
                </Button>
                {checkoutSession.checkoutUrl ? (
                  <a
                    href={checkoutSession.checkoutUrl}
                    className="flex min-h-10 w-full items-center justify-center rounded-xl border border-line bg-white px-4 text-xs font-semibold text-ink/75 transition hover:border-green/35 hover:text-green"
                  >
                    Pay with Card or USSD instead →
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutSession(null);
                    setFundError(null);
                  }}
                  className="w-full py-1.5 text-center text-xs font-medium text-ink/50 hover:text-ink"
                >
                  Change amount
                </button>
              </div>
            </div>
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
                onChange={(e) => {
                  setAmount(e.target.value.replace(/\D/g, ""));
                  if (fundError) setFundError(null);
                }}
              />
              <div className="mt-3 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
                {QUICK_FUND.map((preset) => {
                  const active = Number(amount) === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setAmount(String(preset));
                        if (fundError) setFundError(null);
                      }}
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
              {fundError ? (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-danger/25 bg-danger/[0.06] px-3 py-2 text-xs font-medium text-danger"
                >
                  {fundError}
                </p>
              ) : null}
              <Button
                type="submit"
                className="mt-4"
                fullWidth
                size="lg"
                disabled={pending}
              >
                Continue{" "}
                {Number(amount) >= 100
                  ? formatNaira(Number(amount), { compact: true })
                  : ""}{" "}
                with Payrant
              </Button>
              <p className="font-mono-num mt-3 text-center text-[10px] text-ink/45">
                INSTANT PALMPAY TRANSFER · CARD · USSD · NO NIN NEEDED
              </p>
            </form>
          )}
        </div>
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
    <section className="app-card p-4 sm:p-5 lg:p-6">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
            Wallet Ledger
          </h2>
          <p className="font-mono-num mt-0.5 text-[10.5px] text-ink/45">
            {filteredLedger.length} {filteredLedger.length === 1 ? "entry" : "entries"}
          </p>
        </div>
        <div
          className="inline-flex rounded-[11px] border border-ink/[0.07] bg-[#f5f4ef] p-[3px]"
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
                "min-h-8 rounded-[8px] px-3 py-1 text-[11px] font-semibold transition",
                ledgerFilter === tab
                  ? "bg-[#07291d] text-white"
                  : "text-ink/55 hover:text-ink"
              )}
            >
              {tab === "ALL" ? "All" : tab === "CREDIT" ? "Credits" : "Debits"}
            </button>
          ))}
        </div>
      </div>
      {filteredLedger.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink/12 bg-[#f5f4ef]/60 px-4 py-8 text-center">
          <p className="text-sm font-medium text-ink/60">
            {ledger.length === 0
              ? "No movements yet. Add money to get started."
              : `No ${ledgerFilter.toLowerCase()} entries found.`}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-ink/[0.07]">
          {filteredLedger.map((l) => {
            const isCredit = l.direction === "CREDIT";
            return (
              <li
                key={l.id}
                className="flex items-center justify-between gap-3 py-3 text-sm transition hover:bg-[#f5f4ef]/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold",
                      isCredit
                        ? "bg-[#e6f6ee] text-green"
                        : "bg-[#f4f3ee] text-ink/70"
                    )}
                    aria-hidden
                  >
                    {isCredit ? "↙" : "↗"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-ink">
                      {l.memo || l.direction}
                    </p>
                    <p className="font-mono-num mt-0.5 text-[10.5px] text-ink/48">
                      {formatNigeriaDateTime(l.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p
                    className={cn(
                      "font-num text-[13.5px] font-semibold tracking-[-0.02em]",
                      isCredit ? "text-green" : "text-ink"
                    )}
                  >
                    {isCredit ? "+" : "-"}
                    {formatNaira(l.amount)}
                  </p>
                  <p className="font-mono-num text-[10px] text-ink/45">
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
        <div className="space-y-4 px-4 pb-6 pt-4 sm:px-5">
          <MotionMobileHeader kicker="Treasury" title="Wallet & Transfers" />
          <Reveal delay={60}>
            <div className="wallet-card overflow-hidden rounded-[22px] p-5 text-white">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-[#f2a63d]">
                    Main Wallet · NGN
                  </p>
                  <BalanceAmount
                    amount={balance}
                    hidden={hidden}
                    variant="card"
                    className="mt-2 text-[34px] text-white"
                  />
                </div>
                <BalanceEyeButton className="h-9 w-9 rounded-full border border-white/16 bg-white/10 text-white hover:bg-white/16 hover:text-white" />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  className="pressable flex h-10 items-center justify-center gap-1.5 rounded-[13px] bg-[#f9f8f3] px-3 text-xs font-bold text-[#052318] shadow-sm"
                >
                  <span className="text-sm leading-none" aria-hidden>+</span>
                  Add money
                </button>
                <button
                  type="button"
                  onClick={() => setXferOpen(true)}
                  className="pressable flex h-10 items-center justify-center gap-1.5 rounded-[13px] border border-white/18 bg-white/12 px-3 text-xs font-semibold text-white transition hover:bg-white/18"
                >
                  <span aria-hidden>↗</span>
                  Send money
                </button>
              </div>

              {commission > 0 && (
                <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-white/12 pt-3">
                  <div>
                    <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-white/60">
                      Cashback ready
                    </p>
                    <p className="font-num text-sm font-bold text-[#86efac]">
                      {formatNaira(commission)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayoutOpen(true)}
                    className="pressable h-8 rounded-full border border-emerald-400/30 bg-emerald-400/18 px-3 text-[11px] font-semibold text-[#86efac]"
                  >
                    Move to Main →
                  </button>
                </div>
              )}
            </div>
          </Reveal>

          {msg && (
            <p
              className="rounded-2xl border border-green/20 bg-green/[0.08] px-3.5 py-2.5 text-sm font-medium text-green"
              role="status"
            >
              {msg}
            </p>
          )}

          <Reveal delay={95}>
            <DedicatedAccountCard
              initialAccount={virtualAccount}
              initialName={profileMeta.name}
              initialEmail={profileMeta.email}
              compact
              onActivated={(va) => {
                setVirtualAccount(va);
                void refresh();
              }}
            />
          </Reveal>

          <Reveal delay={120}>
            <div className="app-card p-4">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/48">
                Airtime → Cash Preview
              </p>
              <AirtimeToCashPreview />
            </div>
          </Reveal>
          <Reveal delay={160}>{ledgerList}</Reveal>
        </div>
      </MobileOnly>

      <DesktopOnly>
        <div className="px-7 py-6 xl:px-9">
          <PageHeader
            kicker="Treasury"
            title="Wallet & Transfers"
            description="Fund anytime via your dedicated PalmPay account or Payrant checkout, and send zero-fee transfers."
          />

          <div className="grid items-start gap-6 xl:grid-cols-12">
            <div className="space-y-4 xl:col-span-5">
              <Reveal delay={60}>
                <div className="wallet-card overflow-hidden rounded-[24px] p-6 text-white">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-[#f2a63d]">
                        Main Wallet · NGN
                      </p>
                      <BalanceAmount
                        amount={balance}
                        hidden={hidden}
                        variant="hero"
                        className="mt-2.5 text-[40px] text-white"
                      />
                    </div>
                    <BalanceEyeButton className="h-9 w-9 rounded-full border border-white/16 bg-white/10 text-white hover:bg-white/16 hover:text-white" />
                  </div>
                  <p className="mt-2.5 flex items-center gap-2 text-xs text-white/62">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
                    Instant Payrant settlement &amp; zero-fee P2P transfers
                  </p>
                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setOpen(true)}
                      className="pressable flex h-[42px] items-center justify-center gap-1.5 rounded-[13px] bg-[#f9f8f3] px-4 text-[13px] font-bold text-[#052318] shadow-sm transition hover:bg-white"
                    >
                      <span aria-hidden>+</span>
                      Add Money
                    </button>
                    <button
                      type="button"
                      onClick={() => setXferOpen(true)}
                      className="pressable flex h-[42px] items-center justify-center gap-1.5 rounded-[13px] border border-white/18 bg-white/12 px-4 text-[13px] font-semibold text-white transition hover:bg-white/18"
                    >
                      <span aria-hidden>↗</span>
                      Send Money
                    </button>
                  </div>
                </div>
              </Reveal>
              <Reveal delay={90}>
                <DedicatedAccountCard
                  initialAccount={virtualAccount}
                  initialName={profileMeta.name}
                  initialEmail={profileMeta.email}
                  compact
                  onActivated={(va) => {
                    setVirtualAccount(va);
                    void refresh();
                  }}
                />
              </Reveal>
              {commission > 0 && (
                <Reveal delay={100}>
                  <div className="app-card flex items-center justify-between gap-4 p-5">
                    <div>
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/48">
                        Cashback &amp; Commission
                      </p>
                      <p className="font-num mt-1 text-2xl font-bold tracking-[-0.03em] text-green">
                        {formatNaira(commission)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPayoutOpen(true)}
                      className="pressable rounded-full bg-[#07291d] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#104833]"
                    >
                      Move to Main →
                    </button>
                  </div>
                </Reveal>
              )}
              <Reveal delay={commission > 0 ? 150 : 100}>
                <div className="app-card p-5">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/48">
                    Airtime → Cash Calculator
                  </p>
                  <AirtimeToCashPreview />
                </div>
              </Reveal>
              {msg && (
                <p className="rounded-2xl border border-green/20 bg-green/[0.08] px-4 py-2.5 text-sm font-medium text-green" role="status">
                  {msg}
                </p>
              )}
            </div>
            <Reveal delay={140} className="xl:col-span-7">{ledgerList}</Reveal>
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
