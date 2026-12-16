"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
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
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import { formatNaira } from "@/lib/money";
import { SkeletonPage } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";

type Pkg = { code: string; name: string; amount: number };
type Biller = { code: string; name: string; packages: Pkg[] };

export default function CableService() {
  const router = useRouter();
  const { runBlocking } = useBlockingLoader();
  const [billers, setBillers] = useState<Biller[]>([]);
  const [billerCode, setBillerCode] = useState("");
  const [smartCard, setSmartCard] = useState("");
  const [packageCode, setPackageCode] = useState("");
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [pin, setPin] = useState("");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "processing" | "delivered" | "failed">("idle");
  const [trail, setTrail] = useState<{ at: string; status: string; note?: string }[]>([]);
  const [orderRef, setOrderRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, start] = useTransition();

  const biller = useMemo(
    () => billers.find((b) => b.code === billerCode),
    [billers, billerCode]
  );
  const pkg = biller?.packages.find((p) => p.code === packageCode);
  const amount = pkg?.amount || 0;
  const smartCardClean = smartCard.replace(/\D/g, "");

  useEffect(() => {
    Promise.all([
      fetch("/api/catalog/billers?category=CABLE").then((r) => r.json()),
      fetch("/api/wallet").then((r) => r.json()),
    ]).then(([b, w]) => {
      const list = b.billers || [];
      setBillers(list);
      if (list[0]) {
        setBillerCode(list[0].code);
        if (list[0].packages?.[0]) setPackageCode(list[0].packages[0].code);
      }
      if (w.balance != null) setBalance(w.balance);
    })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function validateIUC() {
    setError(null);
    setCustomerName(null);
    if (!billerCode || smartCardClean.length < 10 || smartCardClean.length > 16) {
      setError("Select a cable provider and enter a valid 10–16 digit smartcard / IUC number");
      return;
    }
    setValidating(true);
    try {
      const res = await fetch("/api/vtu/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "IUC",
          billerCode,
          smartCard: smartCardClean,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid IUC");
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
      setError("Validate smartcard / IUC first");
      return;
    }
    if (!pkg) {
      setError("Select a package");
      return;
    }
    if (balance != null && balance < amount) {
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
        const res = await fetch("/api/vtu/cable", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            billerCode,
            smartCard: smartCardClean,
            packageCode,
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
        else validateIUC();
      }}
    >
      <div
        className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
        role="group"
        aria-label="Cable provider"
      >
        {billers.map((b) => {
          const active = billerCode === b.code;
          return (
            <button
              key={b.code}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setBillerCode(b.code);
                setPackageCode(b.packages[0]?.code || "");
                setCustomerName(null);
              }}
              className={cn(
                "pressable min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold transition",
                active
                  ? "border-green-deep bg-green-deep text-paper shadow-[0_8px_18px_-12px_rgba(10,46,34,.85)]"
                  : "border-line bg-paper/80 text-ink/80 hover:border-green"
              )}
            >
              {b.name}
            </button>
          );
        })}
      </div>

      <Input
        label="Smartcard / IUC number"
        mono
        inputMode="numeric"
        maxLength={16}
        value={smartCard}
        onChange={(e) => {
          setSmartCard(e.target.value.replace(/\D/g, "").slice(0, 16));
          setCustomerName(null);
          setError(null);
        }}
        placeholder="7029608802"
      />
      <Button type="button" variant="ghost" fullWidth onClick={validateIUC} disabled={validating}>
        {validating ? "Validating…" : "Validate & show name"}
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
              VERIFIED SUBSCRIBER
            </p>
            <p className="mt-0.5 truncate text-base font-semibold text-ink">
              {customerName}
            </p>
          </div>
        </div>
      )}

      <Picker
        label={`Package · ${biller?.name || ""}`}
        value={packageCode}
        placeholder="Select a package…"
        options={(biller?.packages || []).map((p) => ({
          value: p.code,
          label: p.name,
          price: formatNaira(p.amount),
        }))}
        onChange={setPackageCode}
        hint={pkg ? `${formatNaira(pkg.amount)} charged on confirm` : "Select a package"}
      />

      {balance != null && amount > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-line bg-paper/85 px-3.5 py-2.5 text-xs">
          <span className="text-ink/60">Balance after</span>
          <span
            className={cn(
              "font-mono-num font-semibold tabular-nums",
              balance < amount ? "text-danger" : "text-ink/80"
            )}
          >
            {balance < amount
              ? "Insufficient — fund wallet"
              : formatNaira(Math.max(0, balance - amount))}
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

      <Button type="submit" fullWidth size="lg" disabled={!customerName || !pkg}>
        Continue ·{" "}
        <span className="font-mono-num">{formatNaira(amount, { compact: true })}</span>
      </Button>
    </form>
  );

  const sheet = (
    <ConfirmPurchaseSheet
      open={open}
      onClose={() => setOpen(false)}
      rows={[
        { label: "Biller", value: biller?.name || billerCode },
        { label: "IUC", value: smartCard, mono: true },
        { label: "Customer", value: customerName || "—" },
        { label: "Package", value: pkg?.name || "—" },
      ]}
      amount={amount}
      balanceAfter={balance != null ? Math.max(0, balance - amount) : null}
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
        orderRef ? (
          <ReceiptCard
            orderRef={orderRef}
            service="CABLE"
            amount={amount}
            planName={`${biller?.name} · ${pkg?.name}`}
            celebrate
            onClose={() => {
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
          <MotionMobileHeader kicker="TV subscriptions" title="Cable TV" />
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
                    Cable TV · DStv, GOtv &amp; StarTimes
                  </p>
                  <h2 className="mt-1 text-lg font-bold tracking-[-0.02em] text-ink">
                    Verify smartcard &amp; renew bouquet
                  </h2>
                </div>
                {form}
              </Card>
            </Reveal>
            <Reveal delay={120} className="xl:col-span-5">
              <aside className="wallet-card sticky top-20 rounded-[24px] p-6 text-white">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-[#f2a63d]">
                    Subscription Preview
                  </p>
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-400/15 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#86efac]">
                    IUC Verified
                  </span>
                </div>
                <p className="mt-4 text-xl font-bold tracking-[-0.02em] text-white">
                  {biller?.name || "Select provider"}
                </p>
                <p className="mt-1 text-sm text-white/70">
                  {pkg?.name || "Choose a bouquet"}
                </p>
                <p className="font-num mt-3 text-[38px] font-bold leading-none tracking-[-0.04em] text-white">
                  {formatNaira(amount)}
                </p>
                {customerName && (
                  <div className="mt-5 border-t border-white/12 pt-4">
                    <p className="font-mono-num text-[10px] uppercase tracking-wider text-[#86efac]">
                      Verified Subscriber
                    </p>
                    <p className="mt-1 font-semibold text-white">{customerName}</p>
                    <p className="font-mono-num mt-0.5 text-xs text-white/65">
                      IUC · {smartCard}
                    </p>
                  </div>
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
