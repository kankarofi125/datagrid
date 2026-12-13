"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { MobileAppMenu } from "@/components/layout/MobileAppMenu";
import { APP_NAV } from "@/components/layout/app-nav";
import { isShellNavActive } from "@/components/layout/shell-nav";
import { RealtimeDot } from "@/components/realtime/RealtimeProvider";
import { FloatingMobileHeader } from "@/components/layout/ShellHeaders";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";

export function AppTopBar({ balance, phone }: { balance: number; phone: string }) {
  const path = usePathname();
  const { hidden } = useBalanceHidden();
  const activeItem = APP_NAV.find((item) => isShellNavActive(path, item));
  const showBalancePill = path !== "/dashboard" && path !== "/wallet";

  return (
    <FloatingMobileHeader
      menu={<MobileAppMenu balance={balance} phone={phone} />}
      eyebrow={
        <span className="flex items-center gap-1.5">
          <RealtimeDot />
          <span>DATAGRID</span>
        </span>
      }
      detail={activeItem?.label || phone || "Control home"}
      trailing={
        <>
          {showBalancePill ? (
            <Link
              href="/wallet?action=fund"
              aria-label="Wallet balance — tap to fund"
              className="pressable inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber/30 bg-white/[0.08] px-2.5 text-paper transition hover:bg-white/[0.14]"
            >
              <span className="font-mono-num text-[11px] font-semibold tracking-tight text-paper">
                <BalanceAmount amount={balance} hidden={hidden} variant="compact" className="text-[11px] text-paper" />
              </span>
              <span className="flex h-4.5 w-4.5 items-center justify-center rounded-md bg-amber text-[11px] font-bold leading-none text-ink">
                +
              </span>
            </Link>
          ) : (
            <Link
              href="/wallet?action=fund"
              className="pressable inline-flex h-10 items-center gap-1 rounded-xl bg-amber px-3 text-xs font-semibold text-ink shadow-[0_6px_16px_-10px_rgba(242,166,61,.9)]"
            >
              <span aria-hidden>+</span>
              <span>Fund</span>
            </Link>
          )}
          <NotificationBell tone="inverse" />
        </>
      }
    />
  );
}
