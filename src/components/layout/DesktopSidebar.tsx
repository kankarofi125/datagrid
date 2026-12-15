"use client";

import { APP_NAV } from "@/components/layout/app-nav";
import { ShellSidebar } from "@/components/layout/ShellSidebar";
import { performClientLogout } from "@/lib/auth/client-logout";
import { resolveAuthDestination } from "@/lib/domains";

export function DesktopSidebar() {
  return (
    <ShellSidebar
      items={APP_NAV}
      homeHref="/dashboard"
      brand="DATAGRID"
      subtitle="OPERATOR CONSOLE"
      ariaLabel="Desktop primary"
      footerLinks={[
        {
          href: "/support",
          label: "SUPPORT",
          compactLabel: "?",
        },
      ]}
      actionLabel="Log out"
      actionCompactLabel="OUT"
      onAction={() =>
        performClientLogout(
          "/api/auth/logout",
          resolveAuthDestination("/login")
        )
      }
    />
  );
}
