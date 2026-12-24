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
  { href: "/admin/users", label: "Customers" },
  { href: "/admin/wallets", label: "Wallet adjustments" },
];

export const INFRA_TABS: readonly AdminSubTab[] = [
  { href: "/admin/providers", label: "Providers" },
  { href: "/admin/gateways", label: "Payment gateways" },
  { href: "/admin/integrations", label: "Integrations" },
];

export const GOVERNANCE_TABS: readonly AdminSubTab[] = [
  { href: "/admin/settings", label: "Platform settings" },
  { href: "/admin/audit", label: "Audit trail" },
  { href: "/admin/team", label: "Admin access" },
];

const WORKSPACES = [
  { tabs: CUSTOMERS_TABS, ariaLabel: "Customers and wallets sections" },
  { tabs: INFRA_TABS, ariaLabel: "Providers and gateways sections" },
  { tabs: GOVERNANCE_TABS, ariaLabel: "Settings and audit sections" },
];

/** The current page's workspace tabs. Rendered by the shell so they stay mounted. */
export function WorkspaceTabs({ className }: { className?: string }) {
  const pathname = useAdminPath();
  const workspace = WORKSPACES.find((w) => w.tabs.some((tab) => tab.href === pathname));
  if (!workspace) return null;
  return <AdminSubTabs key={workspace.ariaLabel} {...workspace} className={className} />;
}

/** On the admin subdomain the proxy also serves these pages without the "/admin" prefix. */
function useAdminPath() {
  const pathname = usePathname();
  return pathname.startsWith("/admin") ? pathname : `/admin${pathname}`;
}

/** Route tabs shared by a workspace's pages: one white tile, the chosen one forest. */
export function AdminSubTabs({
  tabs,
  ariaLabel,
  className,
}: {
  tabs: readonly AdminSubTab[];
  ariaLabel: string;
  className?: string;
}) {
  const pathname = useAdminPath();

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "no-scrollbar w-full max-w-full overflow-x-auto rounded-[16px] bg-card p-1 sm:w-fit",
        className
      )}
    >
      <div
        className="slide-nav flex min-w-full items-center gap-1"
        style={{ "--slide-bg": "var(--forest)", "--slide-radius": "12px" } as React.CSSProperties}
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
                "pressable flex min-h-11 flex-auto shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[12px] px-3.5 text-[13px] font-semibold transition-colors lg:min-h-9",
                active ? "bg-forest text-white" : "text-ink/72 hover:text-ink"
              )}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span className="num text-[13px] font-extrabold">{tab.count}</span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
