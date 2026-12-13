"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { APP_NAV } from "@/components/layout/app-nav";
import {
  ShellMenuButton,
  ShellMobileMenuPanel,
} from "@/components/layout/ShellMobileMenu";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { clearClientCaches } from "@/lib/client-cache";

export function MobileAppMenu({
  balance = 0,
  phone,
}: {
  balance?: number;
  phone: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { hidden } = useBalanceHidden();

  const whatsapp = process.env.NEXT_PUBLIC_WHATSAPP || "2348000000000";
  const supportHref = `https://wa.me/${whatsapp}?text=${encodeURIComponent(
    "Hi DataGrid support"
  )}`;

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      await clearClientCaches();
      setOpen(false);
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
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
          <div className="wallet-card relative overflow-hidden rounded-2xl p-4 text-paper">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-amber">
                  Wallet balance
                </p>
                <div className="mt-1">
                  <BalanceAmount
                    amount={balance}
                    hidden={hidden}
                    variant="hero"
                    className="text-[1.45rem] text-paper"
                  />
                </div>
                {phone && (
                  <p className="mt-1.5 truncate font-mono-num text-[11px] text-paper/65">
                    {phone}
                  </p>
                )}
              </div>
              <Link
                href="/wallet?action=fund"
                onClick={() => setOpen(false)}
                className="pressable inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-amber px-3.5 text-xs font-semibold text-ink shadow-sm"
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
                href={supportHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className="pressable flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#25D366]/30 bg-[#25D366]/10 px-3 text-xs font-semibold text-[#137a3a]"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden
                >
                  <path d="M12 2C6.48 2 2 6.2 2 11.5c0 1.85.52 3.58 1.43 5.08L2 22l5.64-1.47A10.3 10.3 0 0 0 12 21c5.52 0 10-4.2 10-9.5S17.52 2 12 2Zm0 17.2c-1.54 0-2.97-.4-4.22-1.1l-.3-.17-3.34.87.9-3.2-.2-.33A7.4 7.4 0 0 1 4.5 11.5C4.5 7.63 7.86 4.5 12 4.5s7.5 3.13 7.5 7-3.36 7.7-7.5 7.7Z" />
                </svg>
                WhatsApp help
              </a>
              <Link
                href="/"
                onClick={() => setOpen(false)}
                className="pressable flex min-h-11 items-center justify-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink/70"
              >
                Marketing site
              </Link>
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
