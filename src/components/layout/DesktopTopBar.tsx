"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { pageTitle, parentOf } from "@/components/layout/page-title";
import { ThemeButton } from "@/components/theme/ThemeControls";
import { BackButton } from "@/components/ui/BackButton";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { BalanceEyeButton } from "@/components/ui/BalanceEyeToggle";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", hour12: false }).format(new Date())
  );
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export function DesktopTopBar({ name, balance }: { name?: string; balance: number }) {
  const path = usePathname();
  const { hidden } = useBalanceHidden();
  const home = path === "/dashboard";
  const firstName = name?.trim().split(/\s+/)[0] || "";
  const title = home ? (firstName ? `${greeting()}, ${firstName}` : greeting()) : pageTitle(path);

  return (
    <header className="sticky top-0 z-20 hidden bg-canvas/95 lg:block">
      <div className="mx-auto flex h-20 w-full max-w-[1400px] items-center justify-between gap-6 px-gutter">
        <div className="flex min-w-0 items-center gap-3 pl-1">
          {!home && (
            <BackButton
              variant="floating"
              condensed
              fallbackHref={parentOf(path)}
              label="Back"
              ariaLabel={`Go back from ${title}`}
              className="rounded-control! border-transparent! shadow-none!"
            />
          )}
          <p className="display truncate text-[26px] leading-tight! text-ink">{title}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={openCustomerCommandPalette}
            aria-label="Search (Ctrl or Command K)"
            className="flex h-11 items-center gap-2.5 rounded-control bg-card px-3.5 text-sm text-ink/65 transition-colors hover:bg-well-2 hover:text-ink xl:w-64"
          >
            <Icon name="search" size={18} />
            <span className="hidden min-w-0 flex-1 truncate text-left xl:block">Search or jump to</span>
            <kbd className="num shrink-0 rounded-md bg-well px-1.5 py-0.5 font-sans text-[11px] font-semibold">⌘K</kbd>
          </button>

          {/* Home and Wallet show the balance themselves. */}
          {!home && path !== "/wallet" && (
            <Link
              href="/wallet"
              aria-label="Open wallet"
              className="flex h-11 items-center rounded-control bg-card px-3.5 transition-colors hover:bg-well-2"
            >
              <BalanceAmount amount={balance} hidden={hidden} variant="compact" className="text-sm! font-semibold text-ink" />
            </Link>
          )}

          <BalanceEyeButton className="h-11 w-11 rounded-control bg-card text-ink opacity-100 hover:bg-well-2" />
          <ThemeButton className="h-11 w-11 rounded-control bg-card text-ink hover:bg-well-2" />
          <NotificationBell />
          {!home && path !== "/wallet" && (
            <ButtonLink href="/wallet?action=fund" variant="secondary" className="ml-1">
              <Icon name="plus" size={18} />
              Add money
            </ButtonLink>
          )}
        </div>
      </div>
    </header>
  );
}
