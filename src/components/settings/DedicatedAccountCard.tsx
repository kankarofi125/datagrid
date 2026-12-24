"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Icon } from "@/components/ui/Icon";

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
        setSuccessMsg("Your permanent PalmPay account is ready.");
        onActivated?.(va);
        router.refresh();
      } catch {
        setError("Network error while activating your dedicated account.");
      }
    });
  }

  const shellClass = embedded ? "space-y-4" : "surface space-y-4 p-5";

  const feeNote = (
    <p className="flex items-start gap-2 text-xs leading-relaxed text-ink/65">
      <Icon name="info" size={16} className="mt-px shrink-0 text-info" />
      <span>
        Our bank transfer partner (Payrant / PalmPay) deducts 1% from each deposit. DataGrid
        charges <span className="num">₦0</span>.
      </span>
    </p>
  );

  if (activeAccount) {
    return (
      <section className={shellClass} aria-label="Dedicated bank account">
        <div className="flex items-center gap-3">
          <span className="icon-tile">
            <Icon name="bank" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink/65">Your bank account</p>
            <h3 className="truncate text-[15px] font-semibold text-ink">
              {activeAccount.bankName || "PalmPay"}
            </h3>
          </div>
        </div>

        <div className="rounded-control bg-well p-4">
          <p className="text-xs text-ink/65">Account number</p>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="num text-[26px] font-bold tracking-[0.04em] text-ink">
              {activeAccount.accountNumber}
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="max-lg:h-11"
              onClick={() => copyNumber(activeAccount.accountNumber)}
            >
              <Icon
                name={copied ? "check" : "copy"}
                size={16}
                className={copied ? "pop text-success [--i:0]" : undefined}
              />
              <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
            </Button>
          </div>
          <p className="mt-3 border-t border-line pt-3 text-xs text-ink/65">Account name</p>
          <p className="mt-0.5 break-words text-sm font-semibold text-ink">
            {activeAccount.accountName}
          </p>
        </div>

        {successMsg ? (
          <p className="rise flex items-center gap-2 text-[13px] font-medium text-success [--i:0]" role="status">
            <Icon name="check-circle" size={16} />
            {successMsg}
          </p>
        ) : null}

        {feeNote}
      </section>
    );
  }

  return (
    <section className={shellClass} aria-label="Activate dedicated bank account">
      <div className="flex items-start gap-3">
        <span className="icon-tile">
          <Icon name="bank" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold text-ink">Get your own account number</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-ink/65">
            Enter your 11-digit NIN or BVN once (CBN Tier 1 requirement). You get a permanent
            PalmPay account in your name for adding money at any time.
          </p>
        </div>
      </div>

      {feeNote}

      {compact && !expanded ? (
        <Button variant="secondary" fullWidth onClick={() => setExpanded(true)}>
          Activate account
        </Button>
      ) : null}

      {expanded ? (
        <form
          onSubmit={handleActivate}
          // Only the compact card opens this on request; elsewhere it arrives with its page.
          className={compact ? "rise space-y-3 [--i:0]" : "space-y-3"}
          noValidate
        >
          <div role="group" aria-label="Identity document type" className="segmented flex">
            {(
              [
                ["nin", "NIN (recommended)"],
                ["bvn", "BVN"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={docType === key}
                className="max-lg:!min-h-11"
                onClick={() => {
                  setDocType(key);
                  setError(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <Input
            name="vaFullName"
            label="Full name on the account"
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
            <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-ink/60">
              <span>Sent encrypted to Payrant. Never stored raw.</span>
              <span className="num">{docNumber.length}/11</span>
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="rise flex items-start gap-2 rounded-control bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger [--i:0]"
            >
              <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" fullWidth={!compact} disabled={pending}>
              {pending ? "Creating PalmPay account…" : "Activate account"}
            </Button>
            {compact ? (
              <Button variant="soft" onClick={() => setExpanded(false)}>
                Later
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}
