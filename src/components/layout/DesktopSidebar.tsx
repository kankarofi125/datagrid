"use client";

import { APP_NAV } from "@/components/layout/app-nav";
import { ShellSidebar } from "@/components/layout/ShellSidebar";
import { clearClientCaches } from "@/lib/client-cache";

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
      onAction={async () => {
        await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "same-origin",
        });
        await clearClientCaches();
        window.location.replace("/login");
      }}
    />
  );
}
