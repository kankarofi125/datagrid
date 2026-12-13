"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useCallback, useEffect, useState, useTransition } from "react";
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
  const [xferPhone, setXferPhone] = useState("");
  const [xferAmount, setXferAmount] = useState("500");
  const [xferPin, setXferPin] = useState("");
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

  function transfer(pinCode?: string) {
    const code = pinCode ?? xferPin;
    if (code.length < 4) return;
    if (pinCode) setXferPin(pinCode);
    start(async () => {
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
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setXferError(data.error || "Transfer failed");
          return;
        }
        setBalance(data.balance);
        setMsg(`Sent ${formatNaira(Number(xferAmount))} to ${data.recipient}`);
        setTransferReceipt({
          orderRef: data.orderRef,
          service: "WALLET_TRANSFER",
          amount: Number(xferAmount),
          phone: data.recipient,
          planName: `Transfer to ${data.recipient}`,
        });
        setXferPin("");
        await refresh();
      });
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
      onClose={() => {
        setOpen(false);
        setFundReceipt(null);
      }}
      title={fundReceipt ? "RECEIPT" : "FUND WALLET"}
    >
      {fundReceipt ? (
        <ReceiptCard
          {...fundReceipt}
          celebrate
          onClose={() => {
            setOpen(false);
            setFundReceipt(null);
          }}
        />
      ) : (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          fund();
        }}
      >
      <Input
        label="Amount (min ₦100)"
        mono
        inputMode="numeric"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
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

  const xferSheet = (
    <Sheet
      open={xferOpen}
      onClose={() => {
        setXferOpen(false);
        setTransferReceipt(null);
      }}
      title={transferReceipt ? "RECEIPT" : "SEND MONEY"}
    >
      {transferReceipt ? (
        <ReceiptCard
          {...transferReceipt}
          celebrate
          onClose={() => {
            setXferOpen(false);
            setTransferReceipt(null);
          }}
        />
      ) : (
      <div className="space-y-3">
        <PhoneInput
          label="Recipient phone"
          value={xferPhone}
          onChange={setXferPhone}
        />
        <Input
          label="Amount"
          mono
          inputMode="numeric"
          value={xferAmount}
          onChange={(e) => setXferAmount(e.target.value)}
        />
        <div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
          {QUICK_SEND.map((preset) => {
            const active = Number(xferAmount) === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={active}
                onClick={() => setXferAmount(String(preset))}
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
        <div>
          <p className="mb-2 text-center text-xs font-medium text-ink/55">
            Enter your transaction PIN — transfer starts automatically
          </p>
          <PinPad
            value={xferPin}
            onChange={setXferPin}
            onDeniedReset={() => setXferError(null)}
            onComplete={(full) => {
              if (!xferPhone.trim() || Number(xferAmount) < 1) {
                setXferError("Enter recipient and amount first");
                return;
              }
              transfer(full);
            }}
            disabled={pending}
            denied={transferPinDenied}
          />
          {xferError && !transferPinDenied && (
            <p className="mt-2 text-center text-xs font-medium text-danger" role="alert">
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
      onClose={() => {
        setPayoutOpen(false);
        setPayoutReceipt(null);
      }}
      title={payoutReceipt ? "RECEIPT" : "COMMISSION → MAIN"}
    >
      {payoutReceipt ? (
        <ReceiptCard
          {...payoutReceipt}
          celebrate
          onClose={() => {
            setPayoutOpen(false);
            setPayoutReceipt(null);
          }}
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
    return <SkeletonPage variant="list" />;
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
            <div className="wallet-card overflow-hidden rounded-[22px] border border-white/10 p-4 text-paper sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-amber">
                    Available balance
                  </p>
                  <BalanceAmount
                    amount={balance}
                    hidden={hidden}
                    variant="hero"
                    className="mt-1.5 text-[1.95rem] text-paper"
                  />
                </div>
                <BalanceEyeButton className="h-10 w-10 border-white/15 bg-white/[0.08] text-paper/85 hover:bg-white/[0.14]" />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  className="pressable flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-amber px-3.5 text-[13px] font-bold text-[#2c1b02] shadow-[0_12px_24px_-14px_rgba(242,166,61,.95)]"
                >
                  <span className="text-base font-normal leading-none" aria-hidden>+</span>
                  Fund wallet
                </button>
                <button
                  type="button"
                  onClick={() => setXferOpen(true)}
                  className="pressable flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-white/16 bg-white/[0.09] px-3.5 text-[13px] font-semibold text-paper transition hover:bg-white/[0.15]"
                >
                  Send money
                  <span aria-hidden>↗</span>
                </button>
              </div>

              {commission > 0 && (
                <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                  <div>
                    <p className="font-mono-num text-[10px] uppercase tracking-wider text-paper/60">
                      Commission ready
                    </p>
                    <p className="font-mono-num text-sm font-semibold text-amber">
                      {formatNaira(commission)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayoutOpen(true)}
                    className="pressable min-h-9 rounded-lg border border-amber/40 bg-amber/15 px-3 text-xs font-semibold text-amber"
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
        <div className="px-8 py-8">
          <PageHeader
            kicker="TREASURY"
            title="WALLET."
            description="Fund with Monnify. Send money to other DataGrid users."
            actions={
              <div className="flex gap-2">
                <Button size="lg" variant="ghost" onClick={() => setXferOpen(true)}>
                  Send
                </Button>
                <Button size="lg" onClick={() => setOpen(true)}>
                  Fund wallet
                </Button>
              </div>
            }
          />

          <div className="grid items-start gap-6 xl:grid-cols-12">
            <div className="space-y-6 xl:col-span-4">
              <Reveal delay={80}>
                <div className="wallet-card overflow-hidden rounded-[22px] p-6 text-paper">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-amber">
                        Available balance
                      </p>
                      <BalanceAmount
                        amount={balance}
                        hidden={hidden}
                        className="mt-2.5 text-paper"
                      />
                    </div>
                    <BalanceEyeButton className="border-white/15 bg-white/[0.08] text-paper/80 hover:bg-white/[0.14]" />
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-4">
                    <Button variant="amber" size="sm" onClick={() => setOpen(true)}>
                      + Fund wallet
                    </Button>
                    <button
                      type="button"
                      onClick={() => setXferOpen(true)}
                      className="pressable flex h-9 items-center justify-center rounded-lg border border-white/15 bg-white/[0.08] text-sm font-semibold text-paper transition hover:bg-white/[0.14]"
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
