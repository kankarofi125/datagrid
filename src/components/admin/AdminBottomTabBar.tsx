"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  isAdminNavActive,
  type AdminNavItem,
} from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/AdminNavIcon";
import { cn } from "@/lib/cn";

const MOBILE_DOCK_ITEMS: readonly AdminNavItem[] = [
  { href: "/admin", label: "Overview", group: "CORE", icon: "overview", exact: true },
  {
    href: "/admin/transactions",
    label: "Ledger",
    group: "CORE",
    icon: "transactions",
    matchPrefixes: ["/admin/transactions", "/admin/analytics"],
  },
  {
    href: "/admin/users",
    label: "Users",
    group: "OPERATIONS",
    icon: "users",
    matchPrefixes: ["/admin/users", "/admin/wallets", "/admin/disputes"],
  },
  {
    href: "/admin/providers",
    label: "Rails",
    group: "INFRASTRUCTURE",
    icon: "rails",
    matchPrefixes: ["/admin/providers", "/admin/gateways", "/admin/integrations"],
  },
];

/**
 * Floating white Liquid-Glass capsule dock for Mobile Admin ERP —
 * unified 1-for-1 with the Option A Customer App dock.
 */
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
  const isMenuRoute = !MOBILE_DOCK_ITEMS.some((item) =>
    isAdminNavActive(pathname, item)
  );
  const menuActive = menuOpen || isMenuRoute;

  return (
    <nav
      aria-label="Admin mobile navigation"
      className="pointer-events-none fixed inset-x-0 z-40 px-3 lg:hidden"
      style={{ bottom: "max(14px, env(safe-area-inset-bottom, 0px))" }}
    >
      <div className="app-liquid-dock pointer-events-auto mx-auto grid h-[62px] w-full max-w-[424px] grid-cols-5 items-center rounded-full p-[5px]">
        {MOBILE_DOCK_ITEMS.map((item) => {
          const active = !menuOpen && isAdminNavActive(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              data-haptic="navigation"
              aria-current={active ? "page" : undefined}
              className={cn(
                "pressable relative flex h-[50px] flex-col items-center justify-center gap-[2px] rounded-full text-[10px] font-semibold transition-all duration-200",
                active
                  ? "app-liquid-dock-active text-white"
                  : "text-ink/52 hover:text-ink/82"
              )}
            >
              <AdminIcon
                name={item.icon}
                className={cn(
                  "h-[17px] w-[17px]",
                  active ? "text-white" : "text-ink/55"
                )}
              />
              <span className="leading-none tracking-tight">{item.label}</span>
              <DockPending active={active} />
            </Link>
          );
        })}

        <button
          type="button"
          onClick={onOpenMenu}
          data-haptic="navigation"
          aria-label="Open admin menu"
          aria-expanded={menuOpen}
          aria-controls={drawerId}
          className={cn(
            "pressable relative flex h-[50px] flex-col items-center justify-center gap-[2px] rounded-full text-[10px] font-semibold transition-all duration-200",
            menuActive
              ? "app-liquid-dock-active text-white"
              : "text-ink/52 hover:text-ink/82"
          )}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={menuActive ? 2.15 : 1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M4 7h16" />
            <path d="M4 12h12" />
            <path d="M4 17h16" />
          </svg>
          <span className="leading-none tracking-tight">Menu</span>
        </button>
      </div>
    </nav>
  );
}

function DockPending({ active }: { active: boolean }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      className={cn(
        "absolute right-2.5 top-2 h-2 w-2 animate-spin rounded-full border-[1.5px]",
        active
          ? "border-white/30 border-t-white"
          : "border-green/25 border-t-green"
      )}
      aria-hidden
    />
  );
}
