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
export function AdminBottomTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin mobile navigation"
      className="pointer-events-none fixed inset-x-0 z-40 px-4 lg:hidden"
      style={{ bottom: "max(14px, env(safe-area-inset-bottom, 0px))" }}
    >
      <div className="app-liquid-dock pointer-events-auto mx-auto grid h-[60px] w-full max-w-[390px] grid-cols-4 items-center rounded-full p-[5px]">
        {MOBILE_DOCK_ITEMS.map((item) => {
          const active = isAdminNavActive(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "pressable relative flex h-[48px] flex-col items-center justify-center gap-[2px] rounded-full text-[10px] font-semibold transition-all duration-200",
                active
                  ? "app-liquid-dock-active text-white"
                  : "text-ink/50 hover:text-ink/80"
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
