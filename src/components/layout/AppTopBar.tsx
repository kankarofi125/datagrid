"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { APP_NAV } from "@/components/layout/app-nav";
import { isShellNavActive } from "@/components/layout/shell-nav";
import { BackButton } from "@/components/ui/BackButton";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { useMobileScrollChrome } from "@/hooks/useMobileScrollChrome";
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import { cn } from "@/lib/cn";

function resolveFallbackHref(path: string): string {
  if (path.startsWith("/history/")) return "/history";
  if (path.startsWith("/buy/")) return "/services";
  return "/dashboard";
}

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
      : path === "/settings" || path.startsWith("/settings/")
        ? "Profile"
        : path === "/help" || path.startsWith("/help/")
          ? "Support"
          : path === "/wallet"
            ? "Wallet"
            : path === "/history"
              ? "Activity"
              : path === "/schedules"
                ? "Auto-Pay"
                : path === "/referrals"
                  ? "Referrals"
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
        {/* Left Isolated Floating Back + Page Title Pill (condenses cleanly to ← orb on scroll) */}
        <BackButton
          variant="floating"
          fallbackHref={resolveFallbackHref(path)}
          label={title}
          ariaLabel={`Back from ${title}`}
          condensed={condensed}
          className={pillSurface}
        />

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
