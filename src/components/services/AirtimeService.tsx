"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { PinPad } from "@/components/buy/PinPad";
import { StatusTrail } from "@/components/buy/StatusTrail";
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { MotionMobileHeader } from "@/components/motion/PageChrome";
import { Reveal } from "@/components/motion/Reveal";
import {
  detectNetwork,
  formatPhoneDisplay,
  NETWORK_COLORS,
  NETWORK_LABELS,
  networkBadgeStyle,
  toLocalPhone,
} from "@/lib/phone";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { SkeletonPage } from "@/components/ui/Skeleton";
import { isPinDenied } from "@/lib/pin-feedback";
import { Card } from "@/components/ui/Card";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { RecipientPicker } from "@/components/services/RecipientPicker";

const QUICK = [100, 200, 500, 1000, 2000, 5000];
const NETWORKS = ["MTN", "AIRTEL", "GLO", "NINEMOBILE"] as const;
type NetworkCode = (typeof NETWORKS)[number];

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
  const { runBlocking } = useBlockingLoader();
  const [phone, setPhone] = useState(initialPhone || "");
  const [manualNetwork, setManualNetwork] = useState<NetworkCode | null>(null);
  const [amount, setAmount] = useState(initialAmount || "500");
  const [balance, setBalance] = useState<number | null>(null);
  const [pin, setPin] = useState("");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "processing" | "delivered" | "failed">("idle");
  const [txStatus, setTxStatus] = useState<string>("DELIVERED");
  const [trail, setTrail] = useState<{ at: string; status: string; note?: string }[]>([]);
  const [orderRef, setOrderRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, start] = useTransition();

  const detectedNetwork = detectNetwork(phone);
  const network = manualNetwork ?? detectedNetwork;
  const local = toLocalPhone(phone);
  const n = Number(amount) || 0;

  useEffect(() => {
    fetch("/api/wallet")
      .then((r) => r.json())
      .then((d) => {
        if (d.balance != null) setBalance(d.balance);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function openSheet() {
    setError(null);
    if (!local) {
      setError("Enter a valid Nigerian phone number");
      return;
    }
    if (!network) {
      setError("Select a network for this phone number");
      return;
    }
    if (n < 100 || n > 100000) {
      setError("Airtime must be ₦100 – ₦100,000");
      return;
    }
    if (balance != null && balance < n) {
      setError("Insufficient balance — fund wallet first");
      return;
    }
    setPin("");
    setStatus("idle");
    setTrail([]);
    setOpen(true);
  }

  function buy(pinCode?: string) {
    const code = pinCode ?? pin;
    if (code.length < 4) return;
    if (pinCode) setPin(pinCode);
    start(async () => {
      await runBlocking(async () => {
        setStatus("processing");
        setError(null);
        const res = await fetch("/api/vtu/airtime", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone: local,
            amount: n,
            networkCode: network,
            pin: code,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatus("failed");
          setError(data.error || "Failed");
          if (data.transaction?.statusTrail) setTrail(data.transaction.statusTrail);
          if (data.balance != null) setBalance(data.balance);
          return;
        }
        setOrderRef(data.transaction.orderRef);
        setTxStatus(data.transaction.status || "DELIVERED");
        setTrail(data.transaction.statusTrail || []);
        if (data.balance != null) setBalance(data.balance);
        setStatus("delivered");
        router.refresh();
      });
    });
  }

  if (loading) {
    return <SkeletonPage variant="form" />;
  }

  const form = (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        openSheet();
      }}
    >
      <RecipientPicker
        value={phone}
        onChange={(next) => {
          setPhone(next);
          setManualNetwork(null);
        }}
        selfPhone={selfPhone}
      />

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-ink/70">Network</p>
          {network && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={networkBadgeStyle(network)}
            >
              <span
                className="pulse-dot h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: NETWORK_COLORS[network] }}
              />
              {NETWORK_LABELS[network]}
              {manualNetwork ? " · Selected" : " · Auto"}
            </span>
          )}
        </div>
        <div
          className="grid grid-cols-4 gap-2"
          role="group"
          aria-label="Mobile network"
        >
          {NETWORKS.map((net) => {
            const active = network === net;
            return (
              <button
                key={net}
                type="button"
                aria-pressed={active}
                onClick={() => setManualNetwork(net)}
                className={cn(
                  "pressable min-h-10 rounded-xl border px-2 py-1.5 text-xs font-semibold transition",
                  active
                    ? "border-green-deep bg-green-deep text-paper shadow-[0_6px_16px_-10px_rgba(10,46,34,.8)]"
                    : "border-line bg-paper/80 text-ink/75 hover:border-green/50"
                )}
              >
                {NETWORK_LABELS[net]}
              </button>
            );
          })}
        </div>
      </div>

      <Input
        label="Amount (₦100 – ₦100,000)"
        mono
        inputMode="numeric"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <div
        className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap"
        role="group"
        aria-label="Quick airtime amounts"
      >
        {QUICK.map((q) => {
          const active = n === q;
          return (
            <button
              key={q}
              type="button"
              aria-pressed={active}
              onClick={() => setAmount(String(q))}
              className={cn(
                "pressable font-mono-num min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold transition",
                active
                  ? "border-green bg-green text-white shadow-[0_6px_16px_-10px_rgba(22,134,83,.8)]"
                  : "border-line bg-paper/80 text-ink/80 hover:border-green/50"
              )}
            >
              {formatNaira(q, { compact: true })}
            </button>
          );
        })}
      </div>
      {balance != null && n >= 100 && (
        <div className="flex items-center justify-between rounded-xl border border-line bg-paper/85 px-3.5 py-2.5 text-xs">
          <span className="text-ink/60">Balance after</span>
          <span
            className={cn(
              "font-mono-num font-semibold tabular-nums",
              balance < n ? "text-danger" : "text-ink/80"
            )}
          >
            {balance < n
              ? "Insufficient — fund wallet"
              : formatNaira(Math.max(0, balance - n))}
          </span>
        </div>
      )}
      {error && !open && (
        <p
          className="rounded-xl border border-danger/20 bg-danger/[0.06] px-3.5 py-2.5 text-sm text-danger"
          role="alert"
        >
          {error}{" "}
          {error.includes("fund") && (
            <Link href="/wallet?action=fund" className="font-semibold underline">
              Wallet
            </Link>
          )}
        </p>
      )}
      <Button type="submit" fullWidth size="lg" disabled={!local || !network || n < 100}>
        Buy airtime · <span className="font-mono-num">{formatNaira(n, { compact: true })}</span>
      </Button>
    </form>
  );

  const pinDenied = status === "failed" && isPinDenied(error);

  const sheet = (
    <Sheet
      open={open}
      onClose={() => status !== "processing" && setOpen(false)}
      title={status === "delivered" ? "RECEIPT" : "CONFIRM"}
    >
      {status === "delivered" && orderRef ? (
        <ReceiptCard
          orderRef={orderRef}
          service="AIRTIME"
          status={txStatus}
          amount={n}
          phone={local}
          networkCode={network}
          celebrate
          onClose={() => {
            setOpen(false);
            router.push(`/history/${orderRef}`);
          }}
        />
      ) : (
        <div className="space-y-4">
          <p className="font-mono-num text-2xl text-green">{formatNaira(n)}</p>
          <p className="text-sm">{local && formatPhoneDisplay(local)}</p>
          {balance != null && (
            <p className="font-mono-num text-xs text-ink/50">
              Balance after: {formatNaira(Math.max(0, balance - n))}
            </p>
          )}
          <p className="text-center text-xs text-ink/50">
            {status === "processing"
              ? "Processing…"
              : "Enter your 4-digit PIN — payment starts automatically"}
          </p>
          <PinPad
            value={pin}
            onChange={setPin}
            onDeniedReset={() => {
              setError(null);
              setStatus("idle");
              setTrail([]);
            }}
            onComplete={(full) => buy(full)}
            disabled={pending}
            denied={pinDenied}
          />
          {!pinDenied && (
            <div className="surface p-3">
              <StatusTrail
                steps={trail}
                activeStatus={
                  status === "processing"
                    ? "PROCESSING"
                    : status === "failed"
                      ? "FAILED"
                      : "PENDING"
                }
              />
            </div>
          )}
          {error && !pinDenied && <p className="text-sm text-danger">{error}</p>}
        </div>
      )}
    </Sheet>
  );

  return (
    <>
      <MobileOnly>
        <div className="space-y-4 px-4 pb-6 pt-4 sm:px-5">
          <MotionMobileHeader kicker="All networks" title="Buy Airtime" />
          <Reveal delay={80}>
            <Card className="p-4 sm:p-5">{form}</Card>
          </Reveal>
        </div>
      </MobileOnly>

      <DesktopOnly>
        <div className="px-7 py-6 xl:px-9">
          <div className="grid max-w-6xl items-start gap-6 xl:grid-cols-12">
            <Reveal delay={60} className="xl:col-span-7">
              <Card className="p-6 xl:p-7">
                <div className="mb-5 border-b border-ink/[0.07] pb-4">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-green">
                    Airtime VTU · All Networks
                  </p>
                  <h2 className="mt-1 text-lg font-bold tracking-[-0.02em] text-ink">
                    Instant recharge (₦100–₦100,000)
                  </h2>
                </div>
                {form}
              </Card>
            </Reveal>
            <Reveal delay={120} className="xl:col-span-5">
              <aside className="wallet-card sticky top-20 rounded-[24px] p-6 text-white">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-[#f2a63d]">
                    Live Order Preview
                  </p>
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-400/15 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#86efac]">
                    Instant VTU
                  </span>
                </div>
                <p className="font-num mt-4 text-[40px] font-bold leading-none tracking-[-0.04em] text-white">
                  {formatNaira(n || 0)}
                </p>
                <p className="mt-2.5 text-sm text-white/75">
                  {local ? formatPhoneDisplay(local) : "Enter phone number"}
                  {network ? ` · ${NETWORK_LABELS[network]}` : ""}
                </p>
                {balance != null && (
                  <div className="mt-5 flex items-center justify-between border-y border-white/12 py-3 text-xs">
                    <span className="text-white/60">Balance after</span>
                    <span className="font-num font-semibold text-[#86efac]">
                      {balance < n
                        ? "Insufficient funds"
                        : formatNaira(Math.max(0, balance - n))}
                    </span>
                  </div>
                )}
                <p className="mt-5 text-xs leading-relaxed text-white/62">
                  Delivered automatically across all Nigerian carriers with auto-refund failover protection.
                </p>
              </aside>
            </Reveal>
          </div>
        </div>
      </DesktopOnly>
      {sheet}
    </>
  );
}
