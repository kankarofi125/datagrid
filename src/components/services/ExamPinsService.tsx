"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Picker } from "@/components/ui/Picker";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { MotionMobileHeader } from "@/components/motion/PageChrome";
import { Reveal } from "@/components/motion/Reveal";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { TokenReceipt } from "@/components/buy/TokenReceipt";
import { Card } from "@/components/ui/Card";
import { formatNaira } from "@/lib/money";
import { SkeletonPage } from "@/components/ui/Skeleton";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";

type Biller = {
  code: string;
  name: string;
  packages: { code: string; name: string; amount: number }[];
};

export default function ExamPinsService() {
  const router = useRouter();
  const { runBlocking } = useBlockingLoader();
  const [billers, setBillers] = useState<Biller[]>([]);
  const [billerCode, setBillerCode] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [balance, setBalance] = useState<number | null>(null);
  const [pin, setPin] = useState("");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "processing" | "delivered" | "failed">("idle");
  const [trail, setTrail] = useState<{ at: string; status: string; note?: string }[]>([]);
  const [orderRef, setOrderRef] = useState<string | null>(null);
  const [examPin, setExamPin] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, start] = useTransition();

  const biller = billers.find((b) => b.code === billerCode);
  const unitAmount = biller?.packages[0]?.amount || 0;
  const amount = unitAmount * quantity;

  useEffect(() => {
    Promise.all([
      fetch("/api/catalog/billers?category=EXAM").then((r) => r.json()),
      fetch("/api/wallet").then((r) => r.json()),
    ]).then(([b, w]) => {
      setBillers(b.billers || []);
      if (b.billers?.[0]) setBillerCode(b.billers[0].code);
      if (w.balance != null) setBalance(w.balance);
    })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function openConfirm() {
    setError(null);
    if (!biller) {
      setError("Select an exam body");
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
        const res = await fetch("/api/vtu/pins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ billerCode, quantity, pin: code }),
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
        setExamPin(data.transaction.token);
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
    <div className="space-y-5">
      <p className="text-sm text-ink/65">
        Result-checker pins delivered in-app. Copy and use on the exam body portal.
      </p>
      <Picker
        label="Exam body"
        value={billerCode}
        placeholder="Select exam body…"
        options={billers.map((b) => ({
          value: b.code,
          label: `${b.code} · ${b.packages[0]?.name || b.name}`,
          price: formatNaira(b.packages[0]?.amount || 0),
        }))}
        onChange={setBillerCode}
        hint={biller ? `${biller.packages[0]?.name || biller.name} · result-checker pin` : "Choose an exam body"}
      />

      <div>
        <p className="mb-1.5 text-xs font-semibold text-ink/70">Quantity (1–5 pins)</p>
        <div className="grid grid-cols-5 gap-2" role="group" aria-label="Pin quantity">
          {[1, 2, 3, 4, 5].map((q) => {
            const active = quantity === q;
            return (
              <button
                key={q}
                type="button"
                aria-pressed={active}
                onClick={() => setQuantity(q)}
                className={
                  active
                    ? "pressable font-mono-num min-h-10 rounded-xl border border-green-deep bg-green-deep text-sm font-semibold text-paper shadow-[0_6px_16px_-10px_rgba(10,46,34,.8)] transition"
                    : "pressable font-mono-num min-h-10 rounded-xl border border-line bg-paper/80 text-sm font-semibold text-ink/75 transition hover:border-green/50"
                }
              >
                {q}
              </button>
            );
          })}
        </div>
      </div>

      {balance != null && amount > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-line bg-paper/85 px-3.5 py-2.5 text-xs">
          <span className="text-ink/60">Balance after</span>
          <span
            className={
              balance < amount
                ? "font-mono-num font-semibold text-danger tabular-nums"
                : "font-mono-num font-semibold text-ink/80 tabular-nums"
            }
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

      <Button fullWidth size="lg" onClick={openConfirm} disabled={!biller}>
        Buy pin · <span className="font-mono-num">{formatNaira(amount, { compact: true })}</span>
      </Button>
    </div>
  );

  const sheet = (
    <ConfirmPurchaseSheet
      open={open}
      onClose={() => setOpen(false)}
      rows={[
        { label: "Exam", value: billerCode, mono: true },
        { label: "Product", value: biller?.packages[0]?.name || "Result checker" },
        { label: "Quantity", value: `${quantity} pin${quantity > 1 ? "s" : ""}`, mono: true },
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
        orderRef && examPin ? (
          <TokenReceipt
            orderRef={orderRef}
            token={examPin}
            label={`${billerCode} PIN`}
            amount={amount}
            meta={biller?.packages[0]?.name}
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
          <MotionMobileHeader kicker="Result checkers" title="Exam PINs" />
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
                    Education · WAEC &amp; NECO
                  </p>
                  <h2 className="mt-1 text-lg font-bold tracking-[-0.02em] text-ink">
                    Instant exam checker PINs
                  </h2>
                </div>
                {form}
              </Card>
            </Reveal>
            <Reveal delay={120} className="xl:col-span-5">
              <aside className="wallet-card sticky top-20 rounded-[24px] p-6 text-white">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-[#f2a63d]">
                    Instant PIN Preview
                  </p>
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-400/15 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#86efac]">
                    Permanent Receipt
                  </span>
                </div>
                <p className="mt-4 text-xl font-bold tracking-[-0.02em] text-white">
                  {biller?.code || "Select exam body"}
                </p>
                <p className="mt-1 text-sm text-white/70">
                  {biller?.packages[0]?.name || "Result checker PIN"}
                </p>
                <p className="font-num mt-3 text-[38px] font-bold leading-none tracking-[-0.04em] text-white">
                  {formatNaira(amount)}
                </p>
                <p className="mt-5 border-t border-white/12 pt-4 text-xs leading-relaxed text-white/62">
                  Your PIN prints large on your receipt and stays permanently accessible anytime inside Activity.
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
