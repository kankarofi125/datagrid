"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Picker } from "@/components/ui/Picker";
import { MobileOnly, DesktopOnly, PageHeader } from "@/components/layout/Responsive";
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
    setValidating(true);
    try {
      const res = await fetch("/api/vtu/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "IUC",
          billerCode,
          smartCard,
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
            smartCard,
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
      <div className="flex flex-wrap gap-2">
        {billers.map((b) => (
          <button
            key={b.code}
            type="button"
            onClick={() => {
              setBillerCode(b.code);
              setPackageCode(b.packages[0]?.code || "");
              setCustomerName(null);
            }}
            className={cn(
              "rounded-lg border px-4 py-2 text-sm font-semibold",
              billerCode === b.code
                ? "border-green bg-green text-white"
                : "border-line hover:border-green"
            )}
          >
            {b.name}
          </button>
        ))}
      </div>

      <Input
        label="Smartcard / IUC number"
        mono
        inputMode="numeric"
        value={smartCard}
        onChange={(e) => {
          setSmartCard(e.target.value);
          setCustomerName(null);
        }}
        placeholder="1234567890"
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

      {error && !open && (
        <p className="text-sm text-danger" role="alert">
          {error}{" "}
          {error.includes("fund") && (
            <Link href="/wallet" className="underline">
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
        <div className="space-y-5 px-4 py-6">
          <MotionMobileHeader kicker="TV" title="CABLE." />
          <Reveal delay={120}>{form}</Reveal>
        </div>
      </MobileOnly>
      <DesktopOnly>
        <div className="px-8 py-8 xl:px-10">
          <PageHeader
            kicker="BILLS · TV"
            title="CABLE TV."
            description="IUC validation returns the customer name before you pay."
          />
          <Reveal delay={140}>
            <Card className="max-w-2xl p-6">{form}</Card>
          </Reveal>
        </div>
      </DesktopOnly>
      {sheet}
    </>
  );
}
