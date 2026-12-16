"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Picker } from "@/components/ui/Picker";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { MotionMobileHeader } from "@/components/motion/PageChrome";
import { Reveal } from "@/components/motion/Reveal";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { Card } from "@/components/ui/Card";
import { TokenReceipt } from "@/components/buy/TokenReceipt";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { SkeletonPage } from "@/components/ui/Skeleton";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";

type Biller = { id: string; code: string; name: string };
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
  const { runBlocking } = useBlockingLoader();
  const [billers, setBillers] = useState<Biller[]>([]);
  const [disco, setDisco] = useState("");
  const [meterType, setMeterType] = useState<MeterType>("prepaid");
  const [meter, setMeter] = useState("");
  const [amount, setAmount] = useState("2000");
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [pin, setPin] = useState("");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "processing" | "delivered" | "failed">("idle");
  const [trail, setTrail] = useState<{ at: string; status: string; note?: string }[]>([]);
  const [orderRef, setOrderRef] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, start] = useTransition();

  const n = Number(amount) || 0;
  const meterClean = meter.replace(/\D/g, "");

  useEffect(() => {
    Promise.all([
      fetch("/api/catalog/billers?category=ELECTRICITY").then((r) => r.json()),
      fetch("/api/wallet").then((r) => r.json()),
    ]).then(([b, w]) => {
      setBillers(b.billers || []);
      if (b.billers?.[0]) setDisco(b.billers[0].code);
      if (w.balance != null) setBalance(w.balance);
    })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function validateMeter() {
    setError(null);
    setCustomerName(null);
    if (!disco || meterClean.length < 10 || meterClean.length > 16) {
      setError("Select a DisCo and enter a 10–16 digit meter / account number");
      return;
    }
    setValidating(true);
    try {
      const res = await fetch("/api/vtu/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "METER",
          disco,
          meter: meterClean,
          meterType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Validation failed");
        return;
      }
      setCustomerName(data.customerName);
    } finally {
      setValidating(false);
    }
  }

  function openConfirm() {
    setError(null);
    if (!customerName) {
      setError("Validate the meter number first to confirm the customer name");
      return;
    }
    if (n < 500 || n > 200000) {
      setError("Amount must be ₦500 – ₦200,000");
      return;
    }
    if (balance != null && balance < n) {
      setError("Insufficient balance — fund wallet");
      return;
    }
    setPin("");
    setStatus("idle");
    setTrail([]);
    setOpen(true);
  }

  function pay(pinCode?: string) {
    const code = pinCode ?? pin;
    if (code.length < 4) return;
    if (pinCode) setPin(pinCode);
    start(async () => {
      await runBlocking(async () => {
        setStatus("processing");
        setError(null);
        const res = await fetch("/api/vtu/electricity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            billerCode: disco,
            meter: meterClean,
            meterType,
            amount: n,
            pin: code,
            customerName,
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
        setToken(data.transaction.token);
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
        if (customerName) openConfirm();
        else validateMeter();
      }}
    >
      <Picker
        label={`DisCo · ${billers.length} available`}
        value={disco}
        placeholder="Select DisCo…"
        options={billers.map((b) => ({
          value: b.code,
          label: DISCO_LABELS[b.code.toUpperCase()] || b.name,
        }))}
        onChange={(v) => {
          setDisco(v);
          setCustomerName(null);
          setError(null);
        }}
        hint={customerName ? `Validated · ${customerName}` : "Choose your distribution company"}
      />

      <div>
        <p className="mb-1.5 text-xs font-semibold text-ink/70">Meter type</p>
        <div
          className="grid grid-cols-2 gap-2"
          role="group"
          aria-label="Meter type"
        >
          {(["prepaid", "postpaid"] as const).map((t) => {
            const active = meterType === t;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setMeterType(t);
                  setCustomerName(null);
                  setError(null);
                }}
                className={cn(
                  "pressable min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold capitalize transition",
                  active
                    ? "border-green-deep bg-green-deep text-paper shadow-[0_6px_16px_-10px_rgba(10,46,34,.8)]"
                    : "border-line bg-paper/80 text-ink/75 hover:border-green/50"
                )}
              >
                {t}
              </button>
            );
          })}
        </div>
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
          setCustomerName(null);
          setError(null);
        }}
        placeholder="04123456789"
      />
      <Button type="button" variant="ghost" fullWidth onClick={validateMeter} disabled={validating}>
        {validating ? "Validating…" : "Validate meter"}
      </Button>
      {customerName && (
        <div className="flex items-center gap-3 rounded-xl border border-green/35 bg-green/[0.06] px-3.5 py-3">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green text-white"
            aria-hidden
          >
            <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none">
              <path
                d="M3.5 8.5 6.5 11.5 12.5 5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="font-mono-num text-[10px] font-semibold tracking-widest text-green">
              VERIFIED METER HOLDER
            </p>
            <p className="mt-0.5 truncate font-semibold text-ink">{customerName}</p>
          </div>
        </div>
      )}

      <Input
        label="Amount (₦500 – ₦200,000)"
        mono
        inputMode="numeric"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        role="group"
        aria-label="Quick electricity amounts"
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

      {balance != null && n >= 500 && (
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

      <Button type="submit" fullWidth size="lg" disabled={!customerName || n < 500}>
        Continue · <span className="font-mono-num">{formatNaira(n, { compact: true })}</span>
      </Button>
    </form>
  );

  const sheet = (
    <ConfirmPurchaseSheet
      open={open}
      onClose={() => setOpen(false)}
      rows={[
        { label: "DisCo", value: DISCO_LABELS[disco.toUpperCase()] || disco, mono: true },
        { label: "Type", value: meterType === "postpaid" ? "Postpaid" : "Prepaid" },
        { label: "Meter", value: meterClean, mono: true },
        { label: "Customer", value: customerName || "—" },
      ]}
      amount={n}
      balanceAfter={balance != null ? Math.max(0, balance - n) : null}
      pin={pin}
      onPinChange={setPin}
      onPinDeniedReset={() => {
        setError(null);
        setStatus("idle");
        setTrail([]);
      }}
      status={status}
      trail={trail}
      error={error}
      pending={pending}
      onConfirm={pay}
      delivered={
        orderRef && token ? (
          <TokenReceipt
            orderRef={orderRef}
            token={token}
            amount={n}
            customerName={customerName}
            meta={`${disco} · ${meterClean}`}
            onDone={() => {
              setOpen(false);
              router.push(`/history/${orderRef}`);
            }}
          />
        ) : null
      }
    />
  );

  return (
    <>
      <MobileOnly>
        <div className="space-y-4 px-4 pb-6 pt-4 sm:px-5">
          <MotionMobileHeader kicker="Power tokens" title="Electricity" />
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
                    Electricity · All Major DisCos
                  </p>
                  <h2 className="mt-1 text-lg font-bold tracking-[-0.02em] text-ink">
                    Validate meter &amp; get instant token
                  </h2>
                </div>
                {form}
              </Card>
            </Reveal>
            <Reveal delay={120} className="xl:col-span-5">
              <aside className="wallet-card sticky top-20 rounded-[24px] p-6 text-white">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-[#f2a63d]">
                    Power Token Preview
                  </p>
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-400/15 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#86efac]">
                    Instant Token
                  </span>
                </div>
                <p className="mt-4 text-xl font-bold tracking-[-0.02em] text-white">
                  {disco || "Select DisCo"}
                </p>
                <p className="font-num mt-2 text-[38px] font-bold leading-none tracking-[-0.04em] text-white">
                  {formatNaira(n || 0)}
                </p>
                {customerName ? (
                  <div className="mt-5 border-t border-white/12 pt-4">
                    <p className="font-mono-num text-[10px] uppercase tracking-wider text-[#86efac]">
                      Verified Meter Holder
                    </p>
                    <p className="mt-1 font-semibold text-white">{customerName}</p>
                    <p className="font-mono-num mt-0.5 text-xs text-white/65">
                      Meter · {meterClean}
                    </p>
                  </div>
                ) : (
                  <p className="mt-5 border-t border-white/12 pt-4 text-xs leading-relaxed text-white/62">
                    Validate your meter to verify the account holder before paying. Your token prints large and stays saved in Activity.
                  </p>
                )}
              </aside>
            </Reveal>
          </div>
        </div>
      </DesktopOnly>
      {sheet}
    </>
  );
}
