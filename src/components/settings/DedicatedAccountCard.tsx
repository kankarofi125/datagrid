"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/cn";

export type DedicatedAccountInfo = {
  accountNumber: string;
  bankName: string;
  accountName: string;
  provider?: string;
};

export function DedicatedAccountCard({
  initialAccount,
  initialName = "",
  initialEmail = "",
  embedded = false,
  compact = false,
  onActivated,
}: {
  initialAccount: DedicatedAccountInfo | null;
  initialName?: string;
  initialEmail?: string;
  embedded?: boolean;
  compact?: boolean;
  onActivated?: (va: DedicatedAccountInfo) => void;
}) {
  const router = useRouter();
  const [account, setAccount] = useState<DedicatedAccountInfo | null>(
    initialAccount
  );
  const [expanded, setExpanded] = useState(!compact);
  const [docType, setDocType] = useState<"nin" | "bvn">("nin");
  const [docNumber, setDocNumber] = useState("");
  const [fullName, setFullName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const activeAccount = account ?? initialAccount;

  async function copyNumber(num: string) {
    try {
      await navigator.clipboard.writeText(num);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked */
    }
  }

  function handleActivate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const digits = docNumber.replace(/\D/g, "");
    if (digits.length !== 11) {
      setError(`Enter a valid 11-digit ${docType.toUpperCase()} number.`);
      return;
    }
    const cleanName = fullName.trim();
    if (cleanName.length < 2) {
      setError("Enter your full name to bind to your dedicated account.");
      return;
    }

    start(async () => {
      try {
        const res = await fetch("/api/wallet/virtual-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentType: docType,
            documentNumber: digits,
            fullName: cleanName,
            ...(email.trim() ? { email: email.trim() } : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.virtualAccount) {
          setError(
            data.error || "Could not create your dedicated account. Please retry."
          );
          return;
        }
        const va: DedicatedAccountInfo = data.virtualAccount;
        setAccount(va);
        setDocNumber("");
        setSuccessMsg("Your permanent PalmPay account is live!");
        onActivated?.(va);
        router.refresh();
      } catch {
        setError("Network error while activating your dedicated account.");
      }
    });
  }

  const shellClass = embedded
    ? "space-y-3"
    : "app-card space-y-3.5 p-4 sm:p-5";

  if (activeAccount) {
    return (
      <section className={shellClass} aria-label="Dedicated bank account">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green">
              Dedicated Bank Account
            </p>
            <h3 className="mt-0.5 text-[15px] font-semibold tracking-[-0.015em] text-ink">
              {activeAccount.bankName || "PalmPay"}
            </h3>
          </div>
          <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full bg-green/10 px-2.5 py-1 text-[10px] font-semibold text-green">
            <span className="h-1.5 w-1.5 rounded-full bg-green" />
            Auto-Credit
          </span>
        </div>

        <div className="rounded-[16px] border border-green/20 bg-[#f6f9f7] p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink/48">
                Account Number
              </p>
              <p className="font-mono-num mt-0.5 text-[22px] font-bold tracking-[0.04em] text-ink tabular-nums sm:text-[24px]">
                {activeAccount.accountNumber}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyNumber(activeAccount.accountNumber)}
              className={cn(
                "pressable inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition",
                copied
                  ? "bg-green text-white"
                  : "border border-green/25 bg-white text-green hover:bg-green/5"
              )}
            >
              {copied ? "Copied ✓" : "Copy"}
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-ink/[0.07] pt-2.5 text-xs">
            <div className="min-w-0">
              <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-ink/45">
                Account Name
              </p>
              <p className="mt-0.5 truncate font-semibold text-ink">
                {activeAccount.accountName}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-ink/45">
                Bank
              </p>
              <p className="mt-0.5 font-semibold text-ink">
                {activeAccount.bankName || "PalmPay"}
              </p>
            </div>
          </div>
        </div>

        {successMsg ? (
          <p className="text-xs font-medium text-green" role="status">
            {successMsg}
          </p>
        ) : null}

        <div className="rounded-xl border border-amber/30 bg-amber/[0.08] px-3 py-2.5 text-[11.5px] leading-relaxed text-ink/78">
          <strong className="font-semibold text-amber-ink">
            1% payment partner fee:
          </strong>{" "}
          Our bank transfer partner (Payrant / PalmPay) automatically deducts{" "}
          <strong className="font-semibold text-ink">1%</strong> on each deposit.
          DataGrid charges <strong className="font-semibold text-ink">₦0</strong>{" "}
          — this charge is not from DataGrid.
        </div>

        <p className="text-[11.5px] leading-relaxed text-ink/55">
          Transfer any amount to this permanent account from any Nigerian bank app. Your
          DataGrid wallet credits automatically.
        </p>
      </section>
    );
  }

  return (
    <section className={shellClass} aria-label="Activate dedicated bank account">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green">
            Dedicated Account · PalmPay
          </p>
          <h3 className="mt-0.5 text-[15px] font-semibold tracking-[-0.015em] text-ink">
            Get your permanent deposit account
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-ink/58">
            Enter your 11-digit <strong className="font-semibold text-ink">NIN or BVN</strong>{" "}
            once (CBN Tier-1 requirement) to generate a permanent PalmPay account number
            bound to your name for instant wallet deposits anytime.
          </p>
        </div>
        {compact && !expanded ? (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="pressable shrink-0 rounded-xl bg-[#07291d] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#104833]"
          >
            Activate
          </button>
        ) : null}
      </div>

      <div className="rounded-xl border border-amber/30 bg-amber/[0.08] px-3 py-2.5 text-[11.5px] leading-relaxed text-ink/78">
        <strong className="font-semibold text-amber-ink">
          1% payment partner fee:
        </strong>{" "}
        Payrant / PalmPay deducts <strong className="font-semibold text-ink">1%</strong>{" "}
        on every incoming bank transfer. DataGrid charges{" "}
        <strong className="font-semibold text-ink">₦0</strong> deposit fee — this fee is
        from the payment gateway, not DataGrid.
      </div>

      {expanded ? (
        <form onSubmit={handleActivate} className="space-y-3 pt-1" noValidate>
          <div
            role="group"
            aria-label="Identity document type"
            className="inline-flex rounded-[11px] border border-ink/[0.08] bg-[#f5f4ef] p-[3px]"
          >
            {(
              [
                ["nin", "NIN (Recommended)"],
                ["bvn", "BVN"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={docType === key}
                onClick={() => {
                  setDocType(key);
                  setError(null);
                }}
                className={cn(
                  "min-h-8 rounded-[8px] px-3 py-1 text-[11px] font-semibold transition",
                  docType === key
                    ? "bg-[#07291d] text-white"
                    : "text-ink/58 hover:text-ink"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <Input
            name="vaFullName"
            label="Full name (bound to bank account)"
            autoComplete="name"
            placeholder="e.g. Yusuf Lawan"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (error) setError(null);
            }}
          />

          {!initialEmail ? (
            <Input
              name="vaEmail"
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
            />
          ) : null}

          <div>
            <Input
              name="vaDocNumber"
              label={`${docType.toUpperCase()} number (11 digits)`}
              mono
              type="text"
              inputMode="numeric"
              enterKeyHint="done"
              maxLength={11}
              placeholder={docType === "nin" ? "12345678901" : "22234567890"}
              value={docNumber}
              onChange={(e) => {
                setDocNumber(e.target.value.replace(/\D/g, "").slice(0, 11));
                if (error) setError(null);
              }}
            />
            <div className="mt-1 flex items-center justify-between text-[10.5px] text-ink/48">
              <span>Encrypted directly to Payrant · never stored raw</span>
              <span className="font-mono-num tabular-nums">{docNumber.length}/11</span>
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-danger/25 bg-danger/[0.06] px-3 py-2 text-xs font-medium text-danger"
            >
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Button type="submit" fullWidth={!compact} disabled={pending}>
              {pending ? "Creating PalmPay account…" : "Activate Dedicated Account"}
            </Button>
            {compact ? (
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="min-h-10 rounded-xl px-3 text-xs font-semibold text-ink/55 hover:text-ink"
              >
                Later
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}
