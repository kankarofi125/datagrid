"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { APP_NAV } from "@/components/layout/app-nav";
import { isShellNavActive } from "@/components/layout/shell-nav";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";

export function AppTopBar({
  balance,
}: {
  balance: number;
  phone?: string;
  name?: string;
}) {
  const path = usePathname();
  const { hidden } = useBalanceHidden();

  // Dashboard mobile renders the full-bleed Option A radiant forest-green hero
  // with integrated DataGrid brand logo, Search, Eye, and Notification controls.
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

  return (
    <header
      className="sticky top-0 z-30 border-b border-ink/[0.07] bg-[#f5f4ef]/90 backdrop-blur-xl lg:hidden"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="mx-auto flex h-[56px] max-w-lg items-center justify-between gap-2.5 px-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/dashboard"
            aria-label="DataGrid home"
            className="pressable grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border border-ink/[0.09] bg-white p-1 shadow-[0_2px_8px_-4px_rgba(6,28,20,0.14)]"
          >
            <BrandLogo variant="mark" tone="default" priority alt="" className="w-full" />
          </Link>
          <p className="truncate text-[15px] font-bold tracking-[-0.02em] text-ink">
            {title}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={openCustomerCommandPalette}
            aria-label="Quick search"
            className="grid h-9 w-9 place-items-center rounded-full border border-ink/[0.09] bg-white text-ink/70 shadow-[0_1px_2px_rgba(6,28,20,0.04)] active:scale-95"
          >
            <svg
              width="15"
              height="15"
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
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/[0.09] bg-white pl-3 pr-1.5 shadow-[0_1px_2px_rgba(6,28,20,0.04)]"
            >
              <BalanceAmount
                amount={balance}
                hidden={hidden}
                variant="compact"
                className="text-[11.5px] font-bold text-ink"
              />
              <span className="grid h-6 w-6 place-items-center rounded-full bg-[#072d20] text-xs font-bold leading-none text-white">
                +
              </span>
            </Link>
          )}

          <NotificationBell />
        </div>
      </div>
    </header>
  );
}
