"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { APP_NAV } from "@/components/layout/app-nav";
import { BackButton } from "@/components/ui/BackButton";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { ThemeButton } from "@/components/theme/ThemeControls";
import { BalanceEyeButton } from "@/components/ui/BalanceEyeToggle";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";

function greetingByNigeriaHour(): string {
  try {
    const hourStr = new Intl.DateTimeFormat("en-NG", {
      timeZone: "Africa/Lagos",
      hour: "numeric",
      hour12: false,
    }).format(new Date());
    const hour = Number(hourStr);
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  } catch {
    return "Welcome back";
  }
}

export function DesktopTopBar({
  name,
  balance,
}: {
  name?: string;
  balance: number;
  phone?: string;
  title?: string;
}) {
  const path = usePathname();
  const { hidden } = useBalanceHidden();
  const navItem = APP_NAV.find(
    (item) =>
      path === item.href ||
      (item.href !== "/dashboard" && path.startsWith(item.href))
  );
  const isHome = path === "/dashboard";
  const onWalletOrHome = isHome || path === "/wallet";
  const firstName = name?.trim().split(/\s+/)[0] || "";
  const heading = isHome
    ? firstName
      ? `${greetingByNigeriaHour()}, ${firstName}`
      : greetingByNigeriaHour()
    : path.startsWith("/buy")
      ? "Services"
      : path.startsWith("/history/")
        ? "Receipt"
        : path === "/help" || path.startsWith("/help/")
          ? "Help & support"
          : navItem?.label || "DataGrid";

  const fallbackHref = path.startsWith("/history/")
    ? "/history"
    : path.startsWith("/buy/")
      ? "/services"
      : "/dashboard";

  return (
    <header className="sticky top-0 z-20 hidden h-[68px] items-center justify-between gap-4 border-b border-line bg-card/85 px-8 backdrop-blur-xl lg:flex xl:px-10">
      <div className="flex min-w-0 items-center gap-3">
        {!isHome && (
          <BackButton
            fallbackHref={fallbackHref}
            label="Back"
            ariaLabel={`Go back from ${heading}`}
          />
        )}
        <p className="truncate text-lg font-semibold tracking-[-0.015em] text-ink">
          {heading}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={openCustomerCommandPalette}
          aria-label="Search (Ctrl or Command K)"
          className="flex h-10 items-center gap-2 rounded-control border border-line bg-well px-3 text-[13px] text-ink/60 transition hover:border-line-strong hover:bg-card hover:text-ink xl:w-64"
        >
          <Icon name="search" size={16} />
          <span className="hidden min-w-0 flex-1 truncate text-left xl:block">
            Search DataGrid
          </span>
          <kbd className="num shrink-0 rounded-md border border-line bg-card px-1.5 py-0.5 text-[11px] font-semibold text-ink/60">
            ⌘K
          </kbd>
        </button>

        {!onWalletOrHome && (
          <Link
            href="/wallet"
            aria-label="Open wallet"
            className="flex h-10 items-center rounded-control border border-line px-3 transition hover:border-line-strong hover:bg-well"
          >
            <BalanceAmount
              amount={balance}
              hidden={hidden}
              variant="compact"
              className="text-[13px] text-ink"
            />
          </Link>
        )}

        <BalanceEyeButton className="h-10 w-10 rounded-control border-line text-ink hover:bg-well" />
        <ThemeButton className="h-10 w-10 border border-line text-ink/70 hover:bg-well hover:text-ink" />
        <NotificationBell />
        <ButtonLink href="/wallet?action=fund" size="sm" className="ml-1">
          <Icon name="plus" size={16} />
          Add money
        </ButtonLink>
      </div>
    </header>
  );
}
