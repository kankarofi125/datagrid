"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

const STEPS = [
  { n: "01", t: "Detect line", d: "0803… snaps to MTN" },
  { n: "02", t: "Pick plan", d: "SME, CG, or gifting" },
  { n: "03", t: "4-digit PIN", d: "Balance shown first" },
  { n: "04", t: "Delivered", d: "Instant receipt trail" },
];

/**
 * Premium hero product card — live checkout terminal preview + 4-step journey.
 */
export function ProductShowcase({ className }: { className?: string }) {
  return (
    <div className={cn("relative", className)}>
      {/* Ambient glow */}
      <div
        className="pointer-events-none absolute -inset-5 rounded-[38px] bg-[radial-gradient(circle_at_68%_18%,rgba(242,166,61,.26),transparent_48%),radial-gradient(circle_at_24%_84%,rgba(22,134,83,.2),transparent_54%)] blur-2xl"
        aria-hidden
      />

      <div className="relative overflow-hidden rounded-[26px] border border-ink/12 bg-white shadow-[0_34px_80px_-36px_rgba(10,46,34,.52)]">
        {/* Top strip */}
        <div className="wallet-card flex items-center justify-between border-b border-white/10 px-5 py-3.5 text-paper">
          <div className="flex items-center gap-2">
            <span className="pulse-dot h-2 w-2 rounded-full bg-amber" />
            <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/85">
              Live checkout desk
            </span>
          </div>
          <span className="rounded-full border border-amber/30 bg-amber/15 px-2 py-0.5 font-mono-num text-[10px] font-semibold text-amber">
            NG · WAT
          </span>
        </div>

        <div className="p-5 sm:p-6">
          {/* Simulated instant delivery ticket */}
          <div className="rounded-2xl border border-green/20 bg-[linear-gradient(135deg,#0f3b2a_0%,#0a2e22_100%)] p-4 text-paper shadow-[0_14px_30px_-20px_rgba(10,46,34,.85)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#ffcc00] ring-4 ring-[#ffcc00]/20" />
                <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-paper/80">
                  MTN · 1GB SME (30D)
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#72e5a2]/15 px-2 py-0.5 font-mono-num text-[10px] font-semibold text-[#86edb0]">
                ✓ Delivered · 8s
              </span>
            </div>

            <div className="mt-3 flex items-end justify-between gap-3 border-t border-white/10 pt-3">
              <div>
                <p className="font-mono-num text-[10px] uppercase tracking-wider text-paper/55">
                  Recipient
                </p>
                <p className="font-mono-num mt-0.5 text-sm font-semibold text-paper">
                  0803 ••• 4821
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono-num text-[10px] uppercase tracking-wider text-paper/55">
                  Wallet debit
                </p>
                <p className="font-mono-num mt-0.5 text-xl font-bold text-amber tabular-nums">
                  ₦400
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4">
            <h2 className="font-display text-[1.55rem] leading-[0.95] text-ink sm:text-[1.75rem]">
              Buy in seconds.{" "}
              <span className="text-green">Track every order.</span>
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ink/60 sm:text-sm">
              Fund once and move data, airtime, power, and TV with automatic
              failover and instant receipts.
            </p>
          </div>

          <ol className="mt-4 grid grid-cols-2 gap-2">
            {STEPS.map((step) => (
              <li
                key={step.n}
                className="flex items-start gap-2.5 rounded-xl border border-line/85 bg-paper/65 p-2.5"
              >
                <span className="font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-green/12 text-[10px] font-bold text-green">
                  {step.n}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-ink">
                    {step.t}
                  </span>
                  <span className="block truncate text-[11px] text-ink/55">
                    {step.d}
                  </span>
                </span>
              </li>
            ))}
          </ol>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Link href="/signup" className="w-full sm:flex-1">
              <Button size="lg" className="w-full">
                Create account
              </Button>
            </Link>
            <Link href="/login" className="w-full sm:flex-1">
              <Button size="lg" variant="ghost" className="w-full">
                Sign in
              </Button>
            </Link>
          </div>

          <p className="mt-3.5 text-center font-mono-num text-[10px] tracking-wide text-ink/50">
            PIN · OTP · OPTIONAL EMAIL 2FA · GOOGLE LINK
          </p>
        </div>
      </div>
    </div>
  );
}
