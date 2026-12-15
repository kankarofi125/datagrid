"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export type AdminSubTab = {
  href: string;
  label: string;
  count?: number;
};

export const CUSTOMERS_TABS: readonly AdminSubTab[] = [
  { href: "/admin/users", label: "Customer Directory" },
  { href: "/admin/wallets", label: "Wallet Adjustments" },
];

export const PLANS_TABS: readonly AdminSubTab[] = [
  { href: "/admin/rates", label: "Data Plans & Pricing" },
  { href: "/admin/services", label: "Networks & Billers" },
];

export const INFRA_TABS: readonly AdminSubTab[] = [
  { href: "/admin/providers", label: "VTU Providers" },
  { href: "/admin/gateways", label: "Payment Gateways" },
  { href: "/admin/integrations", label: "System Health" },
];

export const GOVERNANCE_TABS: readonly AdminSubTab[] = [
  { href: "/admin/settings", label: "Platform Settings" },
  { href: "/admin/audit", label: "Audit Trail" },
];

/**
 * Accessible horizontal route-tab navigation for consolidated Admin ERP workspaces.
 * Uses `<nav>` + `aria-current="page"` with a bottom underline indicator (never color alone).
 */
export function AdminSubTabs({
  tabs,
  ariaLabel,
  className,
}: {
  tabs: readonly AdminSubTab[];
  ariaLabel: string;
  className?: string;
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "no-scrollbar -mx-1 flex flex-nowrap items-center gap-1 overflow-x-auto border-b border-line px-1",
        className
      )}
    >
      {tabs.map((tab) => {
        const active =
          pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative shrink-0 whitespace-nowrap px-3.5 py-2.5 text-[13px] font-semibold transition-colors",
              active
                ? "text-[#0a2e22] after:absolute after:inset-x-1 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-[#168653]"
                : "text-ink/52 hover:text-ink"
            )}
          >
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={cn(
                  "font-mono-num ml-1.5 rounded-full px-1.5 py-0.5 text-[10px]",
                  active
                    ? "bg-green/12 text-green"
                    : "bg-ink/[0.06] text-ink/50"
                )}
              >
                {tab.count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
