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
  { href: "/admin/providers", label: "VTU Rails" },
  { href: "/admin/gateways", label: "Gateways" },
  { href: "/admin/integrations", label: "Integrations" },
];

export const GOVERNANCE_TABS: readonly AdminSubTab[] = [
  { href: "/admin/settings", label: "Platform Settings" },
  { href: "/admin/audit", label: "Audit Trail" },
];

/**
 * Option A segmented route-tab navigation for consolidated Admin ERP workspaces.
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
        "no-scrollbar flex flex-nowrap items-center gap-1 overflow-x-auto rounded-[15px] border border-ink/[0.06] bg-[#ebe9e1] p-1 sm:inline-flex",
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
              "pressable relative flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[11px] px-3.5 py-1.5 text-[12.5px] font-semibold transition-all",
              active
                ? "bg-gradient-to-br from-[#104833] to-[#072d20] text-white shadow-[0_6px_14px_-8px_rgba(7,45,32,0.65)]"
                : "text-ink/58 hover:text-ink"
            )}
          >
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={cn(
                  "font-mono-num rounded-full px-1.5 py-0.5 text-[10px]",
                  active
                    ? "bg-white/15 text-[#86efac]"
                    : "bg-ink/[0.07] text-ink/55"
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
