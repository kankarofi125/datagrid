"use client";

import { Suspense, useCallback, useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { Sheet } from "@/components/ui/Sheet";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { formatServiceLabel } from "@/components/ui/StatusBadge";
import { formatNaira, MAX_TRANSFER_NGN } from "@/lib/money";
import { cn } from "@/lib/cn";
import { WalletSkeleton } from "@/components/layout/PageSkeletons";
import { LoadFailure } from "@/components/ui/Skeleton";
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { BalanceTile } from "@/components/dashboard/BalanceTile";
import { CardTitle } from "@/components/dashboard/shared";
import { PageShell } from "@/components/motion/PageChrome";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { PinEntry } from "@/components/buy/PinEntry";
import { orderKeys } from "@/lib/order-keys";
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
  if (parts.length === 0) return "DG";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

const TRANSFER = "/api/wallet/transfer";
const PAYOUT = "/api/wallet/commission/payout";
const NO_ANSWER = "No answer yet. Enter your PIN to try again: the money moves only once.";

/**
 * Sends a transfer or payout under a key that stays the same until the server has said what
 * became of it. Null when no answer came back.
 */
async function sendMoney(endpoint: string, order: object, pin: string) {
  const attempt = orderKeys.open(endpoint, order);
  orderKeys.sending(attempt);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...order, pin, idempotencyKey: attempt.key }),
    });
    const data = await res.json();
    orderKeys.heard(attempt, { ok: res.ok, status: res.status, code: data.code });
    return { ok: res.ok, data };
  } catch {
    orderKeys.heard(attempt, null);
    return null;
  }
}

const QUICK_SEND = [500, 1000, 2000, 5000];
const QUICK_FUND = [1000, 2000, 5000, 10000];
/** Deducted by the bank transfer partner from each deposit. */
const PARTNER_FEE_RATE = 0.01;

type WalletTab = "fund" | "send" | "statement";
const TABS: [WalletTab, string, GlyphName][] = [
  ["fund", "Add money", "add"],
  ["send", "Send", "send"],
  ["statement", "Statement", "activity"],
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
  const [profileMeta, setProfileMeta] = useState({ name: "", email: "", phone: "" });
  const [ledgerFilter, setLedgerFilter] = useState<"ALL" | "CREDIT" | "DEBIT">("ALL");
  const { hidden } = useBalanceHidden();
  const [open, setOpen] = useState(false);
  const [xferOpen, setXferOpen] = useState(false);
  const [xferStep, setXferStep] = useState<"details" | "confirm">("details");
  const [xferPhone, setXferPhone] = useState("");
  const [xferAmount, setXferAmount] = useState("500");
  const [xferPin, setXferPin] = useState("");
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
            phone: String(d.profile.phone || ""),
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
              error: data.error || "Could not find a DataGrid account.",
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
    // One that got no answer can have been paid already, which is why there is less in the wallet.
    const { unanswered } = orderKeys.open(TRANSFER, { phone: digits, amount: amt });
    if (amt > balance && !unanswered) {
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
    setXferError(unanswered ? NO_ANSWER : null);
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
          const reply = await sendMoney(TRANSFER, { phone: xferDigits, amount: Number(xferAmount) }, code);
          if (!reply) {
            setXferPin("");
            setXferError(NO_ANSWER);
            return;
          }
          const { ok, data } = reply;
          if (!ok) {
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
        const reply = await sendMoney(PAYOUT, {}, code);
        if (!reply) {
          setPayoutPin("");
          setPayoutError(NO_ANSWER);
          return;
        }
        const { ok, data } = reply;
        if (!ok) {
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
              Check and enter your PIN
            </span>
            <Button
              variant="soft"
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

          <div className="forest-card p-5">
            <p className="text-sm font-semibold text-moss">You are sending</p>
            <p className="display num mt-1 text-[2.75rem] text-ink">{formatNaira(parsedXferAmount)}</p>
            <dl className="mt-5 text-sm">
              <div className="flex items-start justify-between gap-3 border-t border-line py-3">
                <dt className="text-ink/72">To</dt>
                <dd className="min-w-0 text-right">
                  <span className="block font-bold text-ink">
                    {recipientLookup.status === "found"
                      ? recipientLookup.name
                      : "DataGrid user"}
                  </span>
                  <span className="num text-[13px] text-ink/72">
                    {recipientLookup.status === "found"
                      ? recipientLookup.phone
                      : xferPhone}
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                <dt className="text-ink/72">Balance after</dt>
                <dd className="num font-bold text-ink">{formatNaira(xferBalanceAfter)}</dd>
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
          <div className="forest-card mb-4 p-5">
            <p className="text-sm font-semibold text-moss">Available rewards</p>
            <p className="display num mt-1 text-[2.25rem] text-ink">
              {formatNaira(commission)}
            </p>
          </div>
          <PinEntry
            value={payoutPin}
            onChange={setPayoutPin}
            onComplete={(full) => {
              if (commission < 1 && !orderKeys.open(PAYOUT, {}).unanswered) {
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
    return <WalletSkeleton />;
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
    <PageShell>
      <h1 className="sr-only">Wallet</h1>

      {msg && (
        <p
          className="rise mb-gutter flex items-start gap-2.5 rounded-[18px] bg-info-soft [--i:0] px-4 py-3.5 text-[15px] font-semibold text-info"
          role="status"
        >
          <Icon name="info" size={18} className="mt-0.5 shrink-0" />
          {msg}
        </p>
      )}

      {/* One tree for both viewports: the columns dissolve on mobile and `order` takes over. */}
      <div className="flex flex-col gap-gutter lg:grid lg:grid-cols-12 lg:items-start">
        <div className="contents lg:col-span-7 lg:flex lg:flex-col lg:gap-gutter xl:col-span-8">
          <BalanceTile balance={balance} phone={profileMeta.phone} className="rise order-1 min-h-52 lg:min-h-64" />

          <div className="rise order-2 grid grid-cols-3 gap-gutter [--i:1]" role="tablist" aria-label="Wallet sections">
            {TABS.map(([key, label, glyph]) => {
              const chosen = tab === key;
              // Lit until one of the two money forms, with its own lit button, is open.
              const lit = key === "fund" && tab === "statement";
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={`wallet-tab-${key}`}
                  aria-selected={chosen}
                  aria-controls="wallet-panel"
                  className={cn(
                    "pressable flex h-24 flex-col items-start justify-between p-3.5 text-left text-sm font-bold lg:h-28 lg:p-5 lg:text-lg",
                    chosen ? "forest-card" : lit ? "amber-card hover:bg-brand-hover" : "surface surface-interactive"
                  )}
                  onClick={() => selectTab(key)}
                >
                  <Glyph
                    name={glyph}
                    size={26}
                    cut={chosen ? "var(--forest)" : lit ? "var(--brand)" : "var(--card)"}
                  />
                  {label}
                </button>
              );
            })}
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
                className="surface rise space-y-5 p-4 pt-5 lg:p-7"
                style={after(0)}
                noValidate
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h2 className="display text-[1.625rem] text-ink lg:text-[2rem]">Send to a DataGrid wallet</h2>
                  <span aria-current="step" className="sr-only">
                    Step 1 of 2: recipient and amount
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
                      <div className="rise flex min-h-16 items-center gap-3 rounded-[18px] bg-success-soft px-3 py-2.5 [--i:0]">
                        <span
                          aria-hidden
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-control bg-forest text-sm font-bold text-white"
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
                        <Icon name="check" strokeWidth={2.6} className="mr-1 shrink-0 text-success" />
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
                  <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {QUICK_SEND.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={parsedXferAmount === preset}
                        onClick={() => {
                          setXferAmount(String(preset));
                          if (xferFormError) setXferFormError(null);
                        }}
                        className="chip num min-h-12! px-2!"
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
              <section className="surface overflow-hidden pb-2" aria-label="Wallet statement">
                {/* The card stays still; its heading and rows arrive. */}
                <div
                  className="rise flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-4 lg:px-6 lg:pt-6"
                  style={after(0)}
                  data-reveal
                >
                  <div>
                    <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Statement</h2>
                    <p className="text-[13px] text-ink/65">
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
                        className="max-lg:min-h-11!"
                      >
                        {key === "ALL" ? "All" : key === "CREDIT" ? "Money in" : "Money out"}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredLedger.length === 0 ? (
                  <div key={ledgerFilter} className="rise flex flex-col items-start gap-4 px-4 py-6 lg:px-6" style={after(1)} data-reveal>
                    <p className="text-[15px] font-semibold text-ink">
                      {ledger.length === 0
                        ? "No movements yet"
                        : ledgerFilter === "CREDIT"
                          ? "No money in among these entries"
                          : "No money out among these entries"}
                    </p>
                    {ledger.length === 0 && (
                      <Button variant="secondary" onClick={() => selectTab("fund")}>
                        Add money
                      </Button>
                    )}
                  </div>
                ) : (
                  groupByDay(filteredLedger).map((group) => (
                    <div key={`${ledgerFilter}-${group.key}`}>
                      <h3
                        className={cn(
                          "px-4 pb-1 pt-4 text-[13px] font-semibold text-ink/65 lg:px-6",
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
                              <div className="list-row px-4 lg:px-6">
                                <span
                                  aria-hidden
                                  className={cn("icon-tile", isCredit && "bg-success-soft text-success")}
                                >
                                  <Icon name={isCredit ? "arrow-down-left" : "arrow-up-right"} size={18} />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="line-clamp-2 text-sm font-semibold text-ink lg:text-[15px]">
                                    {ledgerTitle(l.memo, isCredit)}
                                  </p>
                                  <p className="num text-xs text-ink/65">{lagosTime(l.createdAt)}</p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p
                                    className={cn(
                                      "num text-sm font-bold lg:text-[15px]",
                                      isCredit ? "text-success" : "text-ink"
                                    )}
                                  >
                                    {isCredit ? "+" : "−"}
                                    {formatNaira(l.amount)}
                                  </p>
                                  <p className="num text-xs text-ink/65">
                                    Balance {hidden ? "₦••••" : formatNaira(l.balanceAfter)}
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
                  className="mx-2 mt-2 flex min-h-12 items-center justify-center gap-1 rounded-[16px] bg-well text-sm font-semibold text-ink hover:bg-well-2"
                >
                  All activity and receipts
                </Link>
              </section>
            )}
          </div>
        </div>

        <div className="contents lg:col-span-5 lg:flex lg:flex-col lg:gap-gutter xl:col-span-4">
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
            <section className="surface rise order-5 p-5 [--i:3] lg:p-6" aria-label="Referral rewards" data-reveal>
              <CardTitle href="/referrals" linkLabel="Open referrals">
                Rewards
              </CardTitle>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <p className="display num whitespace-nowrap text-[2rem] text-ink">
                  {hidden ? "₦••••" : formatNaira(commission)}
                </p>
                <Button variant="secondary" onClick={() => setPayoutOpen(true)}>
                  Move to wallet
                </Button>
              </div>
            </section>
          )}

          <section className="surface rise order-6 p-5 [--i:4] lg:p-6" aria-labelledby="wallet-limits" data-reveal>
            <h2 id="wallet-limits" className="text-[17px] font-bold tracking-[-0.02em] text-ink">
              Limits
            </h2>
            <dl className="mt-3 text-sm">
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-ink/72">Smallest transfer</dt>
                <dd className="num font-bold text-ink">{formatNaira(50, { compact: true })}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-line py-2">
                <dt className="text-ink/72">Largest transfer</dt>
                <dd className="num font-bold text-ink">{formatNaira(MAX_TRANSFER_NGN, { compact: true })}</dd>
              </div>
            </dl>
            <ButtonLink href="/help" variant="soft" fullWidth className="mt-3">
              Get help
            </ButtonLink>
          </section>
        </div>
      </div>

      <Suspense fallback={null}>
        <ActionLink onAction={selectTab} />
      </Suspense>
      {fundReceiptSheet}
      {xferSheet}
      {payoutSheet}
    </PageShell>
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
    <section className="surface rise space-y-5 p-4 pt-5 lg:p-7" style={style} data-reveal>
      <div>
        <h2 className="display text-[1.625rem] text-ink lg:text-[2rem]">Add money by bank transfer</h2>
        <p className="mt-2 max-w-xl text-[15px] leading-normal text-ink/72">
          {hasAccount
            ? "Send any amount to your account number from any Nigerian bank app. It arrives in your wallet by itself."
            : "Activate your account number first. Then send money to it from any Nigerian bank app."}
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
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {QUICK_FUND.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={value === preset}
              onClick={() => setAmount(String(preset))}
              className="chip num min-h-12! px-2!"
            >
              {formatNaira(preset, { compact: true })}
            </button>
          ))}
        </div>
      </div>

      <dl className="rounded-[18px] bg-well px-4 py-1 text-sm">
        <div className="flex justify-between gap-3 border-b border-line py-3">
          <dt className="text-ink/72">You transfer</dt>
          <dd className="num font-bold text-ink">{formatNaira(value)}</dd>
        </div>
        <div className="flex justify-between gap-3 border-b border-line py-3">
          <dt className="text-ink/72">Partner fee (1%)</dt>
          <dd className="num font-bold text-ink">−{formatNaira(fee)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-3.5">
          <dt className="font-bold text-ink">Your wallet gets about</dt>
          <dd className="display num text-2xl text-ink">{formatNaira(value - fee)}</dd>
        </div>
      </dl>
    </section>
  );
}
