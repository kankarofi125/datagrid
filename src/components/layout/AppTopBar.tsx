"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { getUserInitials } from "@/components/layout/app-nav";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { pageTitle, parentOf } from "@/components/layout/page-title";
import { openAppMenu } from "@/components/layout/places";
import { BackButton } from "@/components/ui/BackButton";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { useMobileScrollChrome } from "@/hooks/useMobileScrollChrome";
import { cn } from "@/lib/cn";

/** The customer's square: opens the menu on a phone. */
export function MenuButton({ name, phone, className }: { name?: string; phone?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={openAppMenu}
      aria-label="Open menu"
      aria-haspopup="dialog"
      data-haptic="navigation"
      className={cn(
        "pressable num grid h-11 w-11 shrink-0 place-items-center rounded-control bg-forest text-[13px] font-bold text-white",
        className
      )}
    >
      {getUserInitials(name, phone)}
    </button>
  );
}

export function AppTopBar({ balance, name, phone }: { balance: number; name?: string; phone?: string }) {
  const path = usePathname();
  const { hidden } = useBalanceHidden();
  const [bellOpen, setBellOpen] = useState(false);
  const { tucked } = useMobileScrollChrome({
    floatThreshold: 14,
    tuckThreshold: 380,
    forceVisible: bellOpen,
    resetKey: path,
  });

  // The dashboard has its own greeting row.
  if (path === "/dashboard") return null;

  const title = pageTitle(path);

  return (
    <header
      className={cn(
        "sticky top-0 z-30 bg-canvas pt-[env(safe-area-inset-top,0px)] focus-within:translate-y-0 lg:hidden",
        "transition-[translate] duration-200 ease-out motion-reduce:transition-none",
        tucked && "-translate-y-full"
      )}
    >
      <div className="mx-auto flex h-16 max-w-lg md:max-w-3xl items-center gap-2.5 px-3">
        <BackButton
          variant="floating"
          condensed
          fallbackHref={parentOf(path)}
          label={title}
          ariaLabel={`Back from ${title}`}
          className="rounded-control! border-transparent! shadow-none!"
        />
        <div className="min-w-0 flex-1">
          <p className="display truncate text-[19px] leading-6! text-ink">{title}</p>
          {path !== "/wallet" && (
            <Link
              href="/wallet?action=fund"
              aria-label="Wallet balance, add money"
              className="relative inline-flex max-w-full items-center gap-1.5 text-xs after:absolute after:-inset-x-2 after:-bottom-3 after:-top-1"
            >
              <BalanceAmount amount={balance} hidden={hidden} variant="compact" className="font-semibold text-ink/70" />
              <span className="shrink-0 font-semibold text-brand">Add</span>
            </Link>
          )}
        </div>
        <NotificationBell tone="floating" onOpenChange={setBellOpen} />
        <MenuButton name={name} phone={phone} />
      </div>
    </header>
  );
}
