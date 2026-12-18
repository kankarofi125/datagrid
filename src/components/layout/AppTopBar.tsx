"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { APP_NAV } from "@/components/layout/app-nav";
import { isShellNavActive } from "@/components/layout/shell-nav";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { useMobileScrollChrome } from "@/hooks/useMobileScrollChrome";
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import { cn } from "@/lib/cn";

export function AppTopBar({
  balance,
}: {
  balance: number;
  phone?: string;
  name?: string;
}) {
  const path = usePathname();
  const { hidden } = useBalanceHidden();
  const [bellOpen, setBellOpen] = useState(false);

  const { scrolled, condensed, tucked } = useMobileScrollChrome({
    floatThreshold: 14,
    tuckThreshold: 380,
    forceVisible: bellOpen,
    resetKey: path,
  });

  // Dashboard mobile renders its own adaptive floating hero/sheet header pills.
  if (path === "/dashboard") {
    return null;
  }

  const activeItem = APP_NAV.find((item) => isShellNavActive(path, item));
  const title = path.startsWith("/buy")
    ? "Services"
    : path.startsWith("/history/")
      ? "Receipt"
      : activeItem?.label || "DataGrid";
  const showBalancePill = path !== "/wallet";
  const pillSurface = scrolled
    ? "floating-glass-pill-elevated"
    : "floating-glass-pill";

  return (
    <header
      className="pointer-events-none sticky top-0 z-30 pb-1.5 lg:hidden"
      style={{ paddingTop: "max(10px, env(safe-area-inset-top, 10px))" }}
    >
      <div
        className={cn(
          "mx-auto flex h-[44px] max-w-lg items-center justify-between gap-2 px-3.5 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] sm:px-5",
          "motion-reduce:transition-none",
          "focus-within:translate-y-0 focus-within:opacity-100",
          tucked && "-translate-y-[calc(100%+24px)] opacity-0"
        )}
      >
        {/* Left Isolated Pill: Brand Mark + Page Title (condenses cleanly on scroll) */}
        <Link
          href="/dashboard"
          aria-label={`${title} — DataGrid home`}
          data-haptic="navigation"
          className={cn(
            "pressable pointer-events-auto inline-flex h-10 min-w-0 items-center rounded-full transition-[padding,box-shadow,background-color] duration-250 ease-out",
            pillSurface,
            condensed ? "w-10 justify-center p-1.5" : "max-w-[48vw] gap-2 pl-1.5 pr-3.5"
          )}
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white p-0.5 shadow-[0_1px_4px_-1px_rgba(6,28,20,0.16)]">
            <BrandLogo variant="mark" tone="default" priority alt="" className="w-full" />
          </span>
          {!condensed && (
            <span className="truncate text-[13.5px] font-bold tracking-[-0.02em] text-ink">
              {title}
            </span>
          )}
        </Link>

        {/* Right Isolated Floating Controls (transparent gaps let page content breathe through) */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={openCustomerCommandPalette}
            aria-label="Quick search"
            className={cn(
              "pressable pointer-events-auto grid h-10 w-10 place-items-center rounded-full text-ink/75 transition hover:text-green active:scale-95",
              pillSurface
            )}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
          </button>

          {showBalancePill && (
            <Link
              href="/wallet?action=fund"
              aria-label="Wallet balance — tap to fund"
              className={cn(
                "pressable pointer-events-auto inline-flex h-10 items-center gap-1.5 rounded-full pl-3 pr-1.5 transition active:scale-[0.98]",
                pillSurface
              )}
            >
              <BalanceAmount
                amount={balance}
                hidden={hidden}
                variant="compact"
                className="text-[11.5px] font-bold text-ink"
              />
              <span className="grid h-7 w-7 place-items-center rounded-full bg-[#072d20] text-xs font-bold leading-none text-white shadow-[0_4px_10px_-4px_rgba(7,45,32,0.7)]">
                +
              </span>
            </Link>
          )}

          <div className="pointer-events-auto">
            <NotificationBell tone="floating" onOpenChange={setBellOpen} />
          </div>
        </div>
      </div>
    </header>
  );
}
