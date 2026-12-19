"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { APP_NAV } from "@/components/layout/app-nav";
import { BackButton } from "@/components/ui/BackButton";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { BalanceEyeButton } from "@/components/ui/BalanceEyeToggle";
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
        ? "Order Receipt"
        : path === "/help" || path.startsWith("/help/")
          ? "Help & Support"
          : navItem?.label || "DataGrid";

  const fallbackHref = path.startsWith("/history/")
    ? "/history"
    : path.startsWith("/buy/")
      ? "/services"
      : "/dashboard";

  return (
    <header className="sticky top-0 z-20 hidden h-[60px] items-center justify-between gap-4 border-b border-ink/[0.075] bg-white/82 px-7 backdrop-blur-xl lg:flex xl:px-9">
      <div className="flex min-w-0 items-center gap-3">
        {!isHome && (
          <BackButton
            fallbackHref={fallbackHref}
            label="Back"
            ariaLabel={`Go back from ${heading}`}
          />
        )}
        <p className="truncate text-[17px] font-semibold tracking-[-0.02em] text-ink">
          {heading}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <button
          type="button"
          onClick={openCustomerCommandPalette}
          className="flex h-9 w-[264px] items-center justify-between gap-2 rounded-xl border border-ink/[0.09] bg-[#f5f4ef] px-3 text-xs text-ink/48 transition hover:border-green/35 hover:bg-white hover:text-ink/75 xl:w-[290px]"
        >
          <span className="truncate">Buy data, send money, find receipt…</span>
          <kbd className="font-mono-num shrink-0 rounded-md border border-ink/10 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-ink/55">
            ⌘K
          </kbd>
        </button>

        {!onWalletOrHome && (
          <div className="flex h-9 items-center gap-1.5 rounded-xl border border-ink/[0.09] bg-white pl-3 pr-1.5 shadow-[0_1px_2px_rgba(6,28,20,0.04)]">
            <BalanceAmount
              amount={balance}
              hidden={hidden}
              variant="compact"
              className="text-xs text-ink"
            />
            <Link
              href="/wallet?action=fund"
              className="pressable ml-1 inline-flex h-7 items-center gap-1 rounded-lg bg-[#072d20] px-2.5 text-[11px] font-semibold text-white transition hover:bg-[#104833]"
            >
              <span aria-hidden>+</span>
              Add
            </Link>
          </div>
        )}

        <BalanceEyeButton className="h-9 w-9 rounded-xl border border-ink/[0.09] bg-white text-ink/70 hover:border-ink/20 hover:text-ink" />
        <NotificationBell />
      </div>
    </header>
  );
}
