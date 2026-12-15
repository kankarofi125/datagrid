"use client";

import Link from "next/link";
import { useState } from "react";
import { APP_NAV, getUserInitials } from "@/components/layout/app-nav";
import { ShellMobileMenuPanel } from "@/components/layout/ShellMobileMenu";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { performClientLogout } from "@/lib/auth/client-logout";
import {
  MARKETING_ORIGIN,
  isSubdomainRoutingActive,
  resolveAuthDestination,
} from "@/lib/domains";
import { cn } from "@/lib/cn";

export function MobileAppMenu({
  balance = 0,
  phone,
  name,
  variant = "light",
}: {
  balance?: number;
  phone: string;
  name?: string;
  variant?: "hero-glass" | "light";
}) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { hidden } = useBalanceHidden();
  const initials = getUserInitials(name, phone);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setOpen(false);
    await performClientLogout(
      "/api/auth/logout",
      resolveAuthDestination("/login")
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu and account navigation"
        aria-expanded={open}
        className={cn(
          "pressable grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold transition",
          variant === "hero-glass"
            ? "border border-white/22 bg-white/14 text-white backdrop-blur-md hover:bg-white/20"
            : "border border-ink/10 bg-[#072d20] text-[#86efac] shadow-[0_2px_8px_-4px_rgba(7,45,32,0.5)] hover:bg-[#104833]"
        )}
      >
        {initials}
      </button>

      <ShellMobileMenuPanel
        open={open}
        onClose={() => setOpen(false)}
        title={name?.trim() || "Account"}
        items={APP_NAV}
        ariaLabel="All app destinations"
        summary={
          <div className="wallet-card relative overflow-hidden rounded-2xl px-4 py-3.5 text-paper">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#86efac]">
                  Wallet{phone ? ` · ${phone}` : ""}
                </p>
                <div className="mt-1">
                  <BalanceAmount
                    amount={balance}
                    hidden={hidden}
                    variant="card"
                    className="text-[1.45rem] text-white"
                  />
                </div>
              </div>
              <Link
                href="/wallet?action=fund"
                onClick={() => setOpen(false)}
                className="pressable inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#f8f7f2] px-3.5 text-xs font-bold text-[#052318] shadow-sm"
              >
                <span aria-hidden>+</span>
                Add
              </Link>
            </div>
          </div>
        }
        footer={
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <a
                href={
                  isSubdomainRoutingActive()
                    ? `${MARKETING_ORIGIN}/support`
                    : "/support"
                }
                onClick={() => setOpen(false)}
                className="pressable flex min-h-11 items-center justify-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink/75"
              >
                Support
              </a>
              <a
                href={isSubdomainRoutingActive() ? MARKETING_ORIGIN : "/"}
                onClick={() => setOpen(false)}
                className="pressable flex min-h-11 items-center justify-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink/70"
              >
                Website
              </a>
            </div>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="pressable flex min-h-11 w-full items-center justify-center rounded-xl border border-danger/20 bg-danger/[0.06] text-xs font-semibold text-danger disabled:opacity-50"
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        }
      />
    </>
  );
}
