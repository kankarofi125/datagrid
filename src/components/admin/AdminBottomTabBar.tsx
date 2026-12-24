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
  "pressable relative flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-[20px] text-[11px] font-semibold leading-none";

/** Phone navigation: the same forest dock as the customer app, with the menu in it. */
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
      className="app-tabbar pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] lg:hidden"
    >
      <div
        className="on-forest slide-nav pointer-events-auto mx-auto grid max-w-md grid-cols-5 gap-1 rounded-[26px] bg-forest p-1.5 shadow-lift ring-1 ring-(--float-line)"
        style={{ "--slide-bg": "rgb(255 255 255 / 0.14)", "--slide-radius": "20px" } as React.CSSProperties}
      >
        {MOBILE_DOCK_ITEMS.map((item, idx) => {
          const active = activeIndex === idx;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => beginOptimisticSwitch(idx)}
              data-haptic="navigation"
              aria-current={active ? "page" : undefined}
              className={cn(SLOT_CLASS, active ? "bg-white/14 text-white" : "text-white/72")}
            >
              <AdminIcon name={item.icon} size={22} lit={active} />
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
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-controls={drawerId}
          className={cn(SLOT_CLASS, menuActive ? "bg-white/14 text-white" : "text-white/72")}
        >
          <Icon name="menu" size={22} strokeWidth={2} />
          <span>Menu</span>
        </button>
      </div>
    </nav>
  );
}

function DockPending() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span aria-hidden className="absolute right-2 top-2 h-1.5 w-1.5 rounded-[2px] bg-brand pulse-dot" />
  ) : null;
}
