"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { useLocalClock } from "@/hooks/useLocalClock";
import { APP_NAV } from "@/components/layout/app-nav";
import { BalanceAmount } from "@/components/ui/BalanceAmount";
import { BalanceEyeButton } from "@/components/ui/BalanceEyeToggle";
import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { FloatingDesktopHeader } from "@/components/layout/ShellHeaders";

export function DesktopTopBar({
  balance,
  phone,
  title,
}: {
  balance: number;
  phone: string;
  title?: string;
}) {
  const clock = useLocalClock();
  const path = usePathname();
  const { hidden } = useBalanceHidden();
  const navItem = APP_NAV.find(
    (item) => path === item.href || (item.href !== "/dashboard" && path.startsWith(item.href))
  );
  const onWalletOrHome = path === "/dashboard" || path === "/wallet";

  return (
    <FloatingDesktopHeader
      kicker={title || "Operator console"}
      title={navItem?.label || "DataGrid"}
      trailing={
        <>
          <div className="hidden items-center gap-2 rounded-xl border border-line bg-white/80 px-2.5 py-1.5 font-mono-num text-[11px] font-medium tracking-wide text-ink/60 xl:flex">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-green" />
            <span className="tabular-nums text-green" title="Nigeria time">
              {clock.time || "—"}
            </span>
          </div>
          <span className="hidden font-mono-num text-[11px] text-ink/50 2xl:inline">
            {phone}
          </span>
          <NotificationBell />
          {!onWalletOrHome && (
            <>
              <div className="flex h-9 items-center gap-1 rounded-xl border border-line bg-white pl-3 pr-1 text-ink shadow-sm">
                <BalanceAmount amount={balance} hidden={hidden} variant="compact" />
                <BalanceEyeButton className="h-8 w-8 border-0 bg-transparent text-ink/60 hover:bg-ink/[0.05] hover:text-ink" />
              </div>
              <Link
                href="/wallet?action=fund"
                className="pressable flex h-9 items-center gap-1.5 rounded-xl bg-green px-3.5 text-sm font-semibold text-white shadow-[0_10px_22px_-12px_rgba(22,134,83,.85)]"
              >
                <span aria-hidden>+</span>
                Fund
              </Link>
            </>
          )}
        </>
      }
    />
  );
}
