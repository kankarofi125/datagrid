"use client";

import { Suspense, useCallback, useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { Sheet } from "@/components/ui/Sheet";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { formatServiceLabel } from "@/components/ui/StatusBadge";
import { formatNaira, MAX_TRANSFER_NGN } from "@/lib/money";
import { cn } from "@/lib/cn";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { BalanceEyeButton } from "@/components/ui/BalanceEyeToggle";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { PinEntry } from "@/components/buy/PinEntry";
import { readPinProblem, type PinProblem } from "@/lib/pin-feedback";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import {
  DedicatedAccountCard,
  type DedicatedAccountInfo,
} from "@/components/settings/DedicatedAccountCard";
import { useRealtimeStatus } from "@/components/realtime/RealtimeProvider";
import { groupByDay, lagosTime } from "@/components/history/day";
import { step } from "@/components/layout/motion";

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
  if (parts.length === 0) return "IP";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function makeClientTransferKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `xfer-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const QUICK_SEND = [500, 1000, 2000, 5000];
const QUICK_FUND = [1000, 2000, 5000, 10000];
/** Deducted by the bank transfer partner from each deposit. */
const PARTNER_FEE_RATE = 0.01;

type WalletTab = "fund" | "send" | "statement";
const TABS: [WalletTab, string][] = [
  ["fund", "Fund"],
  ["send", "Send"],
  ["statement", "Statement"],
];

/** Memos can hold service codes ("WALLET_FUND", "EXAM_PIN DG-…", "Scheduled DATA"); show those as words. */
function ledgerTitle(memo: string | null, isCredit: boolean): string {
  if (!memo) return isCredit ? "Money in" : "Money out";
  if (/^[A-Z_]+$/.test(memo)) return formatServiceLabel(memo);
  const banked = memo.replace(/^(?:Payrant|Monnify) (?:(?:dedicated )?transfer|checkout)/, "Bank transfer");
  if (banked !== memo) return banked;
  const coded = /^(DATA|AIRTIME|ELECTRICITY|CABLE|EXAM_PIN|IDENTITY) (.+)$/.exec(memo);
  if (coded) return `${formatServiceLabel(coded[1])} · ${coded[2]}`;
  const scheduled = /^Scheduled ([A-Z_]+)$/.exec(memo);
  return scheduled ? `Scheduled ${formatServiceLabel(scheduled[1]).toLowerCase()}` : memo;
}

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
  const [xferPinProblem, setXferPinProblem] = useState<PinProblem | null>(null);
  const [payoutPinProblem, setPayoutPinProblem] = useState<PinProblem | null>(null);
  const [fundReceipt, setFundReceipt] = useState<WalletReceipt | null>(null);
  const [transferReceipt, setTransferReceipt] = useState<WalletReceipt | null>(null);
  const [payoutReceipt, setPayoutReceipt] = useState<WalletReceipt | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // The entrance delays apply on opening only. A change of tab or filter starts at once.
  const [switched, setSwitched] = useState(false);
  const after = (index: number) => step(switched ? index : index + 2);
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

  const verifyLegacyCheckout = useCallback(
    async (ref: string) => {
      setMsg("Confirming payment…");
      try {
        const res = await fetch(
          `/api/wallet/fund/verify?reference=${encodeURIComponent(ref)}`
        );
        const data = await res.json().catch(() => ({}));
        if (data.ok) {
          const via = data.provider === "MONNIFY" ? "Monnify" : "Payrant";
          setMsg(`Wallet funded via ${via}.`);
          if (data.orderRef) {
            setFundReceipt({
              orderRef: data.orderRef,
              service: "WALLET_FUND",
              amount: Number(data.amount ?? 0),
              planName: `${via} funding`,
            });
            setOpen(true);
          }
          await refresh();
        } else if (data.pending) {
          setMsg("Payment is still pending confirmation.");
        } else {
          setMsg(data.error || "Could not confirm payment");
        }
      } catch {
        setMsg("Could not confirm payment. Check your connection.");
      }
    },
    [refresh]
  );

  useEffect(() => {
    return subscribe((evt) => {
      if (["wallet:funded", "tx:delivered", "tx:refunded"].includes(evt.type)) {
        void refresh();
        if (evt.type === "wallet:funded") {
          const amt = Number(evt.payload?.amount ?? 0);
          if (amt > 0) {
            setMsg(`Received ${formatNaira(amt)} via Payrant.`);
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
      await verifyLegacyCheckout(ref);
      const url = new URL(window.location.href);
      url.searchParams.delete("payrantOrder");
      url.searchParams.delete("payrantRef");
      url.searchParams.delete("monnifyRef");
      url.searchParams.delete("paymentReference");
      window.history.replaceState({}, "", url.pathname + url.search);
    })();
  }, [verifyLegacyCheckout]);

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
              error: data.error || "Could not find an DataGrid account.",
            },
          });
          return;
        }
        setLookupCache({
          phone: xferDigits,
          state: {
            status: "found",
            name: String(data.recipient.name || "DataGrid user"),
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

  /** Returns the send flow to its first step. The Send tab stays active. */
  const dismissTransferSheet = useCallback(() => {
    setTransferReceipt(null);
    setXferStep("details");
    setXferPin("");
    setXferError(null);
    setXferPinProblem(null);
    setXferFormError(null);
    setXferIdemKey("");
  }, []);

  /** Leaves the send tab. */
  const closeTransferSheet = useCallback(() => {
    setXferOpen(false);
    dismissTransferSheet();
  }, [dismissTransferSheet]);

  const closeFundSheet = useCallback(() => {
    setFundReceipt(null);
  }, []);

  const closePayoutSheet = useCallback(() => {
    setPayoutOpen(false);
    setPayoutReceipt(null);
    setPayoutPin("");
    setPayoutError(null);
    setPayoutPinProblem(null);
  }, []);

  function proceedToTransferConfirm(e: React.FormEvent) {
    e.preventDefault();
    setXferFormError(null);
    setXferError(null);
    setXferPinProblem(null);

    const digits = xferPhone.replace(/\D/g, "");
    if (digits.length !== 11) {
      setXferFormError("Enter a valid 11-digit recipient phone number.");
      return;
    }
    if (recipientLookup.status === "loading") {
      setXferFormError("Still checking the recipient account. Wait a moment.");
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
          setXferPinProblem(null);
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
            const problem = readPinProblem(data);
            if (problem) setXferPinProblem(problem);
            else setXferError(data.error || "Transfer failed");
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
        setPayoutPinProblem(null);
        setPayoutReceipt(null);
        const res = await fetch("/api/wallet/commission/payout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: code }),
        });
        const data = await res.json();
        if (!res.ok) {
          const problem = readPinProblem(data);
          if (problem) setPayoutPinProblem(problem);
          else setPayoutError(data.error || "Payout failed");
          return;
        }
        setBalance(data.balance);
        setMsg(`Moved ${formatNaira(data.amount)} of rewards to your wallet`);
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

  const tab: WalletTab = xferOpen ? "send" : open ? "fund" : "statement";

  function selectTab(next: WalletTab) {
    if (next !== tab) setSwitched(true);
    if (next !== "send") closeTransferSheet();
    if (next !== "fund") {
      setOpen(false);
      closeFundSheet();
    }
    if (next === "fund") setOpen(true);
    if (next === "send") setXferOpen(true);
  }

  const parsedXferAmount = Number(xferAmount) || 0;
  const xferBalanceAfter = Math.max(0, balance - parsedXferAmount);

  const fundReceiptSheet = (
    <Sheet open={open && Boolean(fundReceipt)} onClose={closeFundSheet} title="Receipt">
      {fundReceipt && (
        <ReceiptCard {...fundReceipt} celebrate onClose={closeFundSheet} />
      )}
    </Sheet>
  );

  const xferSheet = (
    <Sheet
      open={xferOpen && (xferStep === "confirm" || Boolean(transferReceipt))}
      onClose={() => {
        if (!pending) dismissTransferSheet();
      }}
      title={transferReceipt ? "Receipt" : "Confirm transfer"}
    >
      {transferReceipt ? (
        <ReceiptCard
          {...transferReceipt}
          celebrate
          onClose={dismissTransferSheet}
        />
      ) : (
        <div className="space-y-4">
          <div
            ref={xferConfirmHeadingRef}
            tabIndex={-1}
            className="flex items-center justify-between gap-2 focus:outline-none"
          >
            <span aria-current="step" className="text-[13px] font-medium text-ink/65">
              Step 2 of 2 · Review and PIN
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="max-lg:h-11"
              onClick={() => {
                setXferStep("details");
                setXferPin("");
                setXferError(null);
                setXferPinProblem(null);
              }}
              disabled={pending}
            >
              <Icon name="arrow-left" size={16} />
              Edit details
            </Button>
          </div>

          <div className="rounded-card border border-line">
            <div className="border-b border-line px-4 py-4 text-center">
              <p className="text-xs text-ink/65">You are sending</p>
              <p className="num mt-1 text-[32px] font-bold leading-tight text-ink">
                {formatNaira(parsedXferAmount)}
              </p>
            </div>
            <dl className="px-4 py-1 text-sm">
              <div className="flex items-center justify-between gap-3 border-b border-line py-3">
                <dt className="text-ink/65">To</dt>
                <dd className="min-w-0 text-right">
                  <span className="block font-semibold text-ink">
                    {recipientLookup.status === "found"
                      ? recipientLookup.name
                      : "DataGrid user"}
                  </span>
                  <span className="num text-xs text-ink/65">
                    {recipientLookup.status === "found"
                      ? recipientLookup.phone
                      : xferPhone}
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-ink/65">Balance after</dt>
                <dd className="num font-semibold text-ink">
                  {formatNaira(xferBalanceAfter)}
                </dd>
              </div>
            </dl>
          </div>

          <div>
            <PinEntry
              value={xferPin}
              onChange={setXferPin}
              onComplete={(full) => transfer(full)}
              disabled={pending}
              hint="Enter your 4-digit PIN. The transfer starts automatically."
              problem={xferPinProblem}
              onResetDone={() => setXferPinProblem(null)}
            />
            {xferError && (
              <p className="mt-2 text-center text-[13px] font-medium text-danger" role="alert">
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
      title={payoutReceipt ? "Receipt" : "Move rewards to wallet"}
    >
      {payoutReceipt ? (
        <ReceiptCard {...payoutReceipt} celebrate onClose={closePayoutSheet} />
      ) : (
        <>
          <div className="mb-4 rounded-card bg-well px-4 py-3 text-center">
            <p className="text-xs text-ink/65">Available rewards</p>
            <p className="num mt-0.5 text-2xl font-bold text-ink">
              {formatNaira(commission)}
            </p>
          </div>
          <PinEntry
            value={payoutPin}
            onChange={setPayoutPin}
            onComplete={(full) => {
              if (commission < 1) {
                setPayoutError("No commission available");
                return;
              }
              payoutCommission(full);
            }}
            disabled={pending}
            hint="Enter your transaction PIN. The payout starts automatically."
            problem={payoutPinProblem}
            onResetDone={() => setPayoutPinProblem(null)}
          />
          {payoutError && (
            <p className="mt-2 text-center text-[13px] font-medium text-danger" role="alert">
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

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9">
      <h1 className="sr-only">Wallet</h1>

      {msg && (
        <p
          className="rise mb-4 flex items-start gap-2 rounded-control bg-info-soft [--i:0] px-4 py-3 text-sm font-medium text-ink"
          role="status"
        >
          <Icon name="info" size={18} className="mt-px shrink-0 text-info" />
          {msg}
        </p>
      )}

      {/* One tree for both viewports: the columns dissolve on mobile and `order` takes over. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5">
        <div className="contents lg:col-span-7 lg:flex lg:flex-col lg:gap-5 xl:col-span-8">
          <section className="bezel rise order-1" aria-label="Wallet balance">
            <div className="bezel-inner navy-card p-5 lg:p-7">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13px] font-medium text-steel-light">Wallet balance</h2>
                <BalanceEyeButton className="h-11 w-11 rounded-full text-steel-light opacity-100 hover:bg-white/10 hover:text-white lg:h-8 lg:w-8" />
              </div>
              <div className="mt-1 lg:mt-3">
                <BalanceAmount amount={balance} hidden={hidden} variant="hero" className="text-white" />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2.5 sm:flex lg:mt-6">
                <Button variant="inverse" onClick={() => selectTab("fund")}>
                  <Icon name="plus" size={18} />
                  Add money
                </Button>
                <Button variant="inverse-ghost" onClick={() => selectTab("send")}>
                  <Icon name="send" size={18} />
                  Send money
                </Button>
              </div>
            </div>
          </section>

          <div className="segmented rise order-2 flex [--i:1]" role="tablist" aria-label="Wallet sections">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`wallet-tab-${key}`}
                aria-selected={tab === key}
                aria-controls="wallet-panel"
                className="max-lg:!min-h-11"
                onClick={() => selectTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            id="wallet-panel"
            role="tabpanel"
            aria-labelledby={`wallet-tab-${tab}`}
            className={cn("min-w-0", tab === "fund" ? "order-4" : "order-3")}
          >
            {tab === "fund" && <FundPanel hasAccount={Boolean(virtualAccount)} style={after(0)} />}

            {tab === "send" && (
              <form
                onSubmit={proceedToTransferConfirm}
                className="surface rise space-y-5 p-5 lg:p-6"
                style={after(0)}
                noValidate
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h2 className="text-base font-semibold text-ink">Send to an DataGrid wallet</h2>
                  <span aria-current="step" className="text-xs text-ink/60">
                    Step 1 of 2 · Recipient and amount
                  </span>
                </div>

                <div className="space-y-2">
                  <PhoneInput
                    name="recipientPhone"
                    label="Recipient phone number"
                    placeholder="0803 123 4567"
                    enterKeyHint="next"
                    value={xferPhone}
                    onChange={(val) => {
                      setXferPhone(val);
                      if (xferFormError) setXferFormError(null);
                    }}
                  />

                  <div aria-live="polite">
                    {recipientLookup.status === "loading" && (
                      <div className="flex min-h-14 items-center gap-2.5 rounded-control bg-well px-4 text-[13px] text-ink/65">
                        <Spinner className="h-4 w-4" />
                        <span>Checking DataGrid account…</span>
                      </div>
                    )}

                    {recipientLookup.status === "found" && (
                      <div className="rise flex min-h-14 items-center gap-3 rounded-control border border-success/30 bg-success-soft px-3 py-2.5 [--i:0]">
                        <span
                          aria-hidden
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success text-[13px] font-semibold text-white"
                        >
                          {recipientInitials(recipientLookup.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">
                            {recipientLookup.name}
                          </p>
                          <p className="text-xs text-success">
                            {recipientLookup.hasName ? "Verified account" : "DataGrid account"} ·{" "}
                            <span className="num">{recipientLookup.phone}</span>
                          </p>
                        </div>
                        <Icon name="check-circle" className="shrink-0 text-success" />
                      </div>
                    )}

                    {recipientLookup.status === "error" && (
                      <p
                        role="alert"
                        className="flex items-start gap-2 rounded-control bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger"
                      >
                        <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                        {recipientLookup.error}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <Input
                    name="transferAmount"
                    label="Amount (₦, minimum 50)"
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
                    {QUICK_SEND.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={parsedXferAmount === preset}
                        onClick={() => {
                          setXferAmount(String(preset));
                          if (xferFormError) setXferFormError(null);
                        }}
                        className="chip num max-sm:px-2"
                      >
                        {formatNaira(preset, { compact: true })}
                      </button>
                    ))}
                  </div>
                </div>

                {xferFormError && (
                  <p role="alert" className="flex items-start gap-2 text-[13px] font-medium text-danger">
                    <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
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
                    ? `Review transfer of ${formatNaira(parsedXferAmount, { compact: true })}`
                    : "Review transfer"}
                </Button>
              </form>
            )}

            {tab === "statement" && (
              <section className="surface overflow-hidden" aria-label="Wallet statement">
                {/* The card stays still; its heading and rows arrive. */}
                <div className="rise flex flex-wrap items-center justify-between gap-3 px-4 py-4 lg:px-6" style={after(0)} data-reveal>
                  <div>
                    <h2 className="text-base font-semibold text-ink">Statement</h2>
                    <p className="text-xs text-ink/60">
                      <span className="num">{filteredLedger.length}</span>{" "}
                      {filteredLedger.length === 1 ? "entry" : "entries"} from your latest 20
                    </p>
                  </div>
                  <div className="segmented max-sm:flex max-sm:w-full" role="group" aria-label="Filter ledger movements">
                    {(["ALL", "CREDIT", "DEBIT"] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setLedgerFilter(key);
                          if (key !== ledgerFilter) setSwitched(true);
                        }}
                        aria-pressed={ledgerFilter === key}
                        className="max-lg:!min-h-11"
                      >
                        {key === "ALL" ? "All" : key === "CREDIT" ? "Money in" : "Money out"}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredLedger.length === 0 ? (
                  <div key={ledgerFilter} className="rise flex flex-col items-center border-t border-line px-6 py-10 text-center" style={after(1)} data-reveal>
                    <span className="icon-tile">
                      <Icon name="receipt" />
                    </span>
                    <p className="mt-3 text-sm font-semibold text-ink">
                      {ledger.length === 0
                        ? "No movements yet"
                        : ledgerFilter === "CREDIT"
                          ? "No money in among these entries"
                          : "No money out among these entries"}
                    </p>
                    {ledger.length === 0 && (
                      <Button variant="secondary" className="mt-4" onClick={() => selectTab("fund")}>
                        Add money
                      </Button>
                    )}
                  </div>
                ) : (
                  groupByDay(filteredLedger).map((group) => (
                    <div key={`${ledgerFilter}-${group.key}`}>
                      <h3
                        className={cn(
                          "border-t border-line bg-well px-4 py-2 text-xs font-medium text-ink/65 lg:px-6",
                          filteredLedger.indexOf(group.rows[0]!) < 10 && "rise"
                        )}
                        style={after(1 + filteredLedger.indexOf(group.rows[0]!))}
                      >
                        {group.label}
                      </h3>
                      <ul>
                        {group.rows.map((l) => {
                          const place = filteredLedger.indexOf(l);
                          const moves = place < 10;
                          const isCredit = l.direction === "CREDIT";
                          return (
                            // Only the first rows move, so a fast scroll never meets blank ones.
                            <li
                              key={l.id}
                              className={moves ? "rise" : undefined}
                              style={moves ? after(1 + place) : undefined}
                              data-reveal={moves ? "" : undefined}
                            >
                              <div className="list-row border-t border-line px-4 lg:px-6">
                                <span
                                  aria-hidden
                                  className={cn("icon-tile", isCredit && "bg-success-soft text-success")}
                                >
                                  <Icon name={isCredit ? "arrow-down-left" : "arrow-up-right"} size={18} />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="line-clamp-2 text-sm font-medium text-ink">
                                    {ledgerTitle(l.memo, isCredit)}
                                  </p>
                                  <p className="num text-xs text-ink/60">{lagosTime(l.createdAt)}</p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p
                                    className={cn(
                                      "num text-sm font-semibold",
                                      isCredit ? "text-success" : "text-ink"
                                    )}
                                  >
                                    {isCredit ? "+" : "−"}
                                    {formatNaira(l.amount)}
                                  </p>
                                  <p className="num text-xs text-ink/60">
                                    Bal {hidden ? "₦••••" : formatNaira(l.balanceAfter)}
                                  </p>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))
                )}
                <Link
                  href="/history"
                  className="flex min-h-12 items-center justify-center gap-1 border-t border-line text-[13px] font-semibold text-brand hover:bg-well hover:text-brand-hover"
                >
                  All activity and receipts
                  <Icon name="chevron-right" size={16} />
                </Link>
              </section>
            )}
          </div>
        </div>

        <div className="contents lg:col-span-5 lg:flex lg:flex-col lg:gap-5 xl:col-span-4">
          <div
            className={cn("rise [--i:2]", tab === "fund" ? "order-3" : "order-4")}
            data-reveal
          >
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
          </div>

          {commission > 0 && (
            <section
              className="surface rise order-5 flex flex-wrap items-center gap-3 p-5 [--i:3]"
              aria-label="Referral rewards"
              data-reveal
            >
              <span className="icon-tile bg-success-soft text-success">
                <Icon name="gift" />
              </span>
              <div className="flex-1">
                <p className="text-xs text-ink/65">Referral rewards</p>
                <p className="num whitespace-nowrap text-xl font-bold text-ink">
                  {hidden ? "₦••••" : formatNaira(commission)}
                </p>
              </div>
              <Button variant="secondary" size="sm" className="max-lg:h-11" onClick={() => setPayoutOpen(true)}>
                Move to wallet
              </Button>
            </section>
          )}

          <section
            className="surface rise order-6 p-5 [--i:4]"
            aria-labelledby="wallet-limits"
            data-reveal
          >
            <h2 id="wallet-limits" className="text-[15px] font-semibold text-ink">
              Limits and help
            </h2>
            <dl className="mt-3 space-y-2 text-[13px]">
              <div className="flex justify-between gap-3">
                <dt className="text-ink/65">Smallest transfer</dt>
                <dd className="num font-semibold text-ink">{formatNaira(50, { compact: true })}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink/65">Largest single transfer</dt>
                <dd className="num font-semibold text-ink">
                  {formatNaira(MAX_TRANSFER_NGN, { compact: true })}
                </dd>
              </div>
            </dl>
            <Link
              href="/help"
              className="mt-2 flex min-h-11 items-center justify-between gap-2 border-t border-line pt-2 text-[13px] font-semibold text-ink hover:text-brand"
            >
              <span className="inline-flex items-center gap-2">
                <Icon name="help" size={18} />
                Get help with your wallet
              </span>
              <Icon name="chevron-right" size={16} />
            </Link>
          </section>

          <AirtimeToCashPreview />
        </div>
      </div>

      <Suspense fallback={null}>
        <ActionLink onAction={selectTab} />
      </Suspense>
      {fundReceiptSheet}
      {xferSheet}
      {payoutSheet}
    </div>
  );
}

/**
 * Follows `?action=fund|send` links clicked while already on this page (the top
 * bar's "Add money"). The first visit is handled by the page's mount effect.
 */
function ActionLink({ onAction }: { onAction: (tab: "fund" | "send") => void }) {
  const action = useSearchParams().get("action");
  const onActionRef = useRef(onAction);

  useEffect(() => {
    onActionRef.current = onAction;
  }, [onAction]);

  useEffect(() => {
    if (action !== "fund" && action !== "send") return;
    const frame = requestAnimationFrame(() => {
      onActionRef.current(action);
      const url = new URL(window.location.href);
      url.searchParams.delete("action");
      window.history.replaceState({}, "", url.pathname + url.search);
    });
    return () => cancelAnimationFrame(frame);
  }, [action]);

  return null;
}

/** Explains funding and shows what a deposit is worth after the partner fee. No request is made. */
function FundPanel({ hasAccount, style }: { hasAccount: boolean; style: CSSProperties }) {
  const [amount, setAmount] = useState("5000");
  const value = Number(amount) || 0;
  const fee = Math.round(value * PARTNER_FEE_RATE * 100) / 100;

  return (
    <section className="surface rise space-y-5 p-5 lg:p-6" style={style} data-reveal>
      <div>
        <h2 className="text-base font-semibold text-ink">Add money by bank transfer</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-ink/65">
          {hasAccount
            ? "Send any amount to your account number from any Nigerian bank app. Your wallet is credited automatically."
            : "Activate your dedicated account first. Then send money to it from any Nigerian bank app."}
        </p>
      </div>

      <div>
        <Input
          name="fundAmount"
          label="How much are you adding? (₦)"
          mono
          type="text"
          inputMode="numeric"
          enterKeyHint="done"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 8))}
        />
        <div className="mt-2.5 grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
          {QUICK_FUND.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={value === preset}
              onClick={() => setAmount(String(preset))}
              className="chip num max-sm:px-2"
            >
              {formatNaira(preset, { compact: true })}
            </button>
          ))}
        </div>
      </div>

      <dl className="rounded-control bg-well px-4 py-1 text-[13px]">
        <div className="flex justify-between gap-3 border-b border-line py-2.5">
          <dt className="text-ink/65">You transfer</dt>
          <dd className="num font-semibold text-ink">{formatNaira(value)}</dd>
        </div>
        <div className="flex justify-between gap-3 border-b border-line py-2.5">
          <dt className="text-ink/65">Partner fee (1%)</dt>
          <dd className="num font-semibold text-ink">−{formatNaira(fee)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="font-semibold text-ink">Wallet receives about</dt>
          <dd className="num text-lg font-bold text-ink">{formatNaira(value - fee)}</dd>
        </div>
      </dl>
    </section>
  );
}

function AirtimeToCashPreview() {
  const [send, setSend] = useState(5000);
  const rate = 0.75;
  const get = Math.floor(send * rate);
  return (
    <section
      className="rise order-7 rounded-card border border-dashed border-line-strong p-5 [--i:5]"
      aria-label="Airtime to cash preview"
      data-reveal
    >
      <p className="text-[13px] font-semibold text-ink">Airtime to cash is coming soon</p>
      <label className="mt-3 flex items-center gap-2 text-[13px] text-ink/65">
        <span>MTN airtime (₦)</span>
        <input
          type="number"
          inputMode="numeric"
          className="num h-11 w-28 rounded-control border border-line-strong bg-card px-3 text-sm text-ink outline-none focus:border-navy focus:ring-2 focus:ring-steel-light/40"
          value={send}
          onChange={(e) => setSend(Number(e.target.value) || 0)}
        />
      </label>
      <p className="mt-2 text-[13px] text-ink/65">
        You would get about <span className="num font-semibold text-ink">{formatNaira(get)}</span> at an
        indicative 75%.
      </p>
    </section>
  );
}
