"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  isAdminNavActive,
  type AdminNavItem,
} from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/AdminNavIcon";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

const MOBILE_DOCK_ITEMS: readonly AdminNavItem[] = [
  { href: "/admin", label: "Overview", group: "CORE", icon: "overview", exact: true },
  {
    href: "/admin/transactions",
    label: "Orders",
    group: "CORE",
    icon: "transactions",
    matchPrefixes: ["/admin/transactions"],
  },
  {
    href: "/admin/users",
    label: "Customers",
    group: "OPERATIONS",
    icon: "users",
    matchPrefixes: ["/admin/users", "/admin/wallets", "/admin/disputes"],
  },
  {
    href: "/admin/providers",
    label: "Providers",
    group: "INFRASTRUCTURE",
    icon: "rails",
    matchPrefixes: ["/admin/providers", "/admin/gateways", "/admin/integrations"],
  },
];

const MENU_TAB_INDEX = MOBILE_DOCK_ITEMS.length; // 4

const SLOT_CLASS =
  "pressable relative flex h-full min-w-0 flex-col items-center justify-end gap-1 pb-2 text-[11px] leading-none transition-colors";

/** Anchored white bottom bar, matching the customer app. */
export function AdminBottomTabBar({
  menuOpen = false,
  drawerId,
  onOpenMenu,
}: {
  menuOpen?: boolean;
  drawerId?: string;
  onOpenMenu?: () => void;
}) {
  const pathname = usePathname();
  const [optimistic, setOptimistic] = useState<{
    index: number;
    fromPath: string;
  } | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current != null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const routeIndex = MOBILE_DOCK_ITEMS.findIndex((item) =>
    isAdminNavActive(pathname, item)
  );
  const resolvedRouteIndex = routeIndex >= 0 ? routeIndex : MENU_TAB_INDEX;

  const activeIndex = menuOpen
    ? MENU_TAB_INDEX
    : optimistic && optimistic.fromPath === pathname
      ? optimistic.index
      : resolvedRouteIndex;

  const menuActive = activeIndex === MENU_TAB_INDEX;

  function beginOptimisticSwitch(index: number) {
    if (index === resolvedRouteIndex) {
      setOptimistic(null);
      return;
    }
    setOptimistic({ index, fromPath: pathname });
    if (resetTimerRef.current != null) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      setOptimistic(null);
    }, 2600);
  }

  return (
    <nav
      aria-label="Admin mobile navigation"
      className="app-tabbar fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
    >
      <div className="mx-auto grid h-(--tabbar-h) w-full max-w-lg grid-cols-5">
        {MOBILE_DOCK_ITEMS.map((item, idx) => {
          const active = activeIndex === idx;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => beginOptimisticSwitch(idx)}
              data-haptic="navigation"
              aria-current={active ? "page" : undefined}
              className={cn(SLOT_CLASS, active ? "font-semibold text-brand" : "font-medium text-ink/60")}
            >
              <AdminIcon name={item.icon} className="h-[22px] w-[22px]" />
              <span className="max-w-full truncate">{item.label}</span>
              <DockPending />
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setOptimistic(null);
            onOpenMenu?.();
          }}
          data-haptic="navigation"
          aria-label="Open admin menu"
          aria-expanded={menuOpen}
          aria-controls={drawerId}
          className={cn(SLOT_CLASS, menuActive ? "font-semibold text-brand" : "font-medium text-ink/60")}
        >
          <Icon name={menuOpen ? "x" : "menu"} size={22} strokeWidth={menuActive ? 2.1 : 1.75} />
          <span>Menu</span>
        </button>
      </div>
    </nav>
  );
}

function DockPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      className="absolute right-2 top-2 h-2 w-2 animate-spin rounded-full border-[1.5px] border-brand/25 border-t-brand"
      aria-hidden
    />
  );
}
