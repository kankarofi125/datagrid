"use client";

import Link from "next/link";
import { useState } from "react";
import { APP_NAV } from "@/components/layout/app-nav";
import {
  ShellMenuButton,
  ShellMobileMenuPanel,
} from "@/components/layout/ShellMobileMenu";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { performClientLogout } from "@/lib/auth/client-logout";
import {
  MARKETING_ORIGIN,
  isSubdomainRoutingActive,
  resolveAuthDestination,
} from "@/lib/domains";

export function MobileAppMenu({
  balance = 0,
  phone,
}: {
  balance?: number;
  phone: string;
}) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { hidden } = useBalanceHidden();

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
      <ShellMenuButton
        label="Open menu — all services"
        expanded={open}
        onClick={() => setOpen(true)}
      />
      <ShellMobileMenuPanel
        open={open}
        onClose={() => setOpen(false)}
        title="MENU"
        items={APP_NAV}
        ariaLabel="All app destinations"
        summary={
          <div className="wallet-card relative overflow-hidden rounded-xl px-3.5 py-3 text-paper">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono-num text-[9px] font-semibold uppercase tracking-[0.14em] text-amber">
                  Wallet{phone ? ` · ${phone}` : ""}
                </p>
                <div className="mt-0.5">
                  <BalanceAmount
                    amount={balance}
                    hidden={hidden}
                    variant="card"
                    className="text-[1.25rem] text-paper"
                  />
                </div>
              </div>
              <Link
                href="/wallet?action=fund"
                onClick={() => setOpen(false)}
                className="pressable inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-amber px-3 text-xs font-bold text-[#2c1b02] shadow-sm"
              >
                <span aria-hidden>+</span>
                Fund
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
                Marketing site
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
