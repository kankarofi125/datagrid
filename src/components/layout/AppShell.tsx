"use client";

import { BottomTabBar } from "@/components/layout/BottomTabBar";
import { AppTopBar } from "@/components/layout/AppTopBar";
import { DesktopSidebar } from "@/components/layout/DesktopSidebar";
import { DesktopTopBar } from "@/components/layout/DesktopTopBar";
import { CustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import { AppProviders } from "@/components/providers/AppProviders";
import { SessionIdleGuard } from "@/components/auth/SessionIdleGuard";

/**
 * Customer App 2026 Shell (Option A + Desktop v2):
 * - Mobile (<lg): Edge-to-edge Option A hero on Home, frosted alabaster topbar on subpages, floating Liquid-Glass capsule dock
 * - Desktop (lg+): Slim forest-obsidian sidebar + frosted alabaster topbar with ⌘K command palette + warm alabaster canvas
 */
export function AppShell({
  name,
  kycTier,
  balance,
  phone,
  children,
}: {
  name?: string;
  kycTier?: string;
  balance: number;
  phone: string;
  children: React.ReactNode;
}) {
  return (
    <AppProviders>
      <SessionIdleGuard />
      <CustomerCommandPalette />
      <div className="customer-app app-canvas min-h-screen lg:flex">
        <div className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:shrink-0">
          <DesktopSidebar name={name} phone={phone} kycTier={kycTier} />
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <AppTopBar balance={balance} />
          <DesktopTopBar balance={balance} phone={phone} name={name} />

          <main
            id="main"
            className="app-canvas flex-1 pb-tabbar lg:pb-0"
          >
            <div className="mx-auto w-full max-w-lg lg:max-w-[1440px]">
              {children}
            </div>
          </main>
        </div>

        <BottomTabBar name={name} phone={phone} kycTier={kycTier} />
      </div>
    </AppProviders>
  );
}
