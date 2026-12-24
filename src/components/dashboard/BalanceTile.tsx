"use client";

import Link from "next/link";
import { useState } from "react";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { BalanceEyeButton } from "@/components/ui/BalanceEyeToggle";
import { Icon } from "@/components/ui/Icon";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";

/** The big forest tile. Shown on Home and Wallet. */
export function BalanceTile({
  balance,
  phone,
  commission = 0,
  className,
}: {
  balance: number;
  phone: string;
  commission?: number;
  className?: string;
}) {
  const { hidden } = useBalanceHidden();
  const [copied, setCopied] = useState(false);
  const walletId = phone ? formatPhoneDisplay(phone) : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(phone);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* the clipboard may be blocked in webviews */
    }
  }

  return (
    <section
      aria-label="Wallet balance"
      className={cn("forest-card grid-mark flex flex-col justify-between p-5 lg:p-7", className)}
    >
      <div className="flex min-h-11 items-start justify-between gap-2">
        <h2 className="pt-0.5 text-sm font-semibold text-moss lg:text-[15px]">Wallet balance</h2>
        <BalanceEyeButton className="-mr-2 -mt-2.5 h-11 w-11 rounded-control text-moss opacity-100 hover:bg-white/10 hover:text-white" />
      </div>

      <div className="mt-6">
        <BalanceAmount amount={balance} hidden={hidden} variant="hero" className="text-white" />
        <div className="-mb-2 mt-3 flex flex-wrap items-center gap-x-5">
          {walletId && (
            <button
              type="button"
              onClick={copy}
              aria-label="Copy wallet ID"
              className="pressable inline-flex min-h-10 items-center gap-2 text-[13px] text-moss hover:text-white"
            >
              {copied ? "Copied" : "Wallet ID"}
              <span className="num font-semibold text-white">{walletId}</span>
              <Icon name={copied ? "check" : "copy"} size={15} className={cn(copied && "pop text-success-bright [--i:0]")} />
            </button>
          )}
          {commission > 0 && (
            <Link href="/referrals" className="inline-flex min-h-10 items-center gap-1.5 text-[13px] font-semibold text-brand">
              <span className="num">{formatNaira(commission, { compact: true })}</span> in rewards
              <Icon name="chevron-right" size={14} />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
