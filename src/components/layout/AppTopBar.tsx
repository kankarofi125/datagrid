"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { APP_NAV } from "@/components/layout/app-nav";
import { isShellNavActive } from "@/components/layout/shell-nav";
import { BackButton } from "@/components/ui/BackButton";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { Icon } from "@/components/ui/Icon";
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

  const { tucked } = useMobileScrollChrome({
    floatThreshold: 14,
    tuckThreshold: 380,
    forceVisible: bellOpen,
    resetKey: path,
  });

  // The dashboard renders its own greeting row.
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
                ? "Auto-pay"
                : path === "/referrals"
                  ? "Referrals"
                  : activeItem?.label || "DataGrid";
  const showBalance = path !== "/wallet";

  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b border-line bg-card pt-[env(safe-area-inset-top,0px)] focus-within:translate-y-0 lg:hidden",
        "transition-[translate] duration-200 ease-out motion-reduce:transition-none",
        tucked && "-translate-y-full"
      )}
    >
      <div className="mx-auto grid h-14 max-w-lg grid-cols-[88px_minmax(0,1fr)_88px] items-center px-2">
        <div className="justify-self-start">
          <BackButton
            variant="floating"
            condensed
            fallbackHref={resolveFallbackHref(path)}
            label={title}
            ariaLabel={`Back from ${title}`}
            className="border-transparent! shadow-none!"
          />
        </div>

        <div className="flex min-w-0 flex-col items-center text-center">
          <p className="max-w-full truncate text-base font-semibold leading-tight tracking-[-0.015em] text-ink">
            {title}
          </p>
          {showBalance && (
            <Link
              href="/wallet?action=fund"
              aria-label="Wallet balance, add money"
              className="pressable relative mt-0.5 inline-flex max-w-full items-center gap-1.5 text-[11px] after:absolute after:-inset-x-3 after:-bottom-2 after:-top-6"
            >
              <BalanceAmount
                amount={balance}
                hidden={hidden}
                variant="compact"
                className="text-[11px] font-semibold text-ink/60"
              />
              <span className="shrink-0 font-semibold text-brand">Add</span>
            </Link>
          )}
        </div>

        <div className="flex items-center justify-self-end">
          <button
            type="button"
            onClick={openCustomerCommandPalette}
            aria-label="Quick search"
            className="pressable grid h-11 w-11 place-items-center rounded-full text-ink transition hover:bg-well"
          >
            <Icon name="search" />
          </button>
          <NotificationBell tone="floating" onOpenChange={setBellOpen} />
        </div>
      </div>
    </header>
  );
}
