"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  isAdminNavActive,
  type AdminNavItem,
} from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/AdminNavIcon";
import { cn } from "@/lib/cn";

const MOBILE_DOCK_ITEMS: readonly AdminNavItem[] = [
  { href: "/admin", label: "Overview", group: "CORE", icon: "overview", exact: true },
  { href: "/admin/analytics", label: "Analytics", group: "CORE", icon: "analytics" },
  { href: "/admin/transactions", label: "Ledger", group: "CORE", icon: "transactions" },
  {
    href: "/admin/users",
    label: "Users",
    group: "OPERATIONS",
    icon: "users",
    matchPrefixes: ["/admin/users", "/admin/wallets"],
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
 * Floating dark obsidian-emerald glass pill dock for Mobile Admin ERP.
 */
export function AdminBottomTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin mobile navigation"
      className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex justify-center px-3 lg:hidden"
    >
      <ul className="erp-dock pointer-events-auto grid w-full max-w-[410px] grid-cols-5 items-center gap-0.5 rounded-full p-1.5">
        {MOBILE_DOCK_ITEMS.map((item) => {
          const active = isAdminNavActive(pathname, item);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "pressable flex flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-medium transition-all",
                  active
                    ? "bg-[#168653]/30 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] ring-1 ring-[#27b373]/40"
                    : "text-paper/55 hover:text-paper/85"
                )}
              >
                <AdminIcon
                  name={item.icon}
                  className={cn(
                    "h-[17px] w-[17px]",
                    active ? "text-[#5eead4]" : "text-paper/60"
                  )}
                />
                <span className="leading-none tracking-tight">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
