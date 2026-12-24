"use client";

import { SessionIdleGuard } from "@/components/auth/SessionIdleGuard";
import { AppRail } from "@/components/layout/AppRail";
import { AppTopBar } from "@/components/layout/AppTopBar";
import { CustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import { DesktopTopBar } from "@/components/layout/DesktopTopBar";
import { Dock } from "@/components/layout/Dock";
import { MobileAppMenu } from "@/components/layout/MobileAppMenu";
import { AppProviders } from "@/components/providers/AppProviders";

/**
 * Customer app shell.
 * Phone and tablet: a top bar on sub-pages and the four-square dock.
 * Desktop (lg+): the forest rail and a bar with search, balance and Add money.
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
        <AppRail name={name} phone={phone} kycTier={kycTier} />

        <div className="flex min-w-0 flex-1 flex-col">
          <AppTopBar balance={balance} name={name} phone={phone} />
          <DesktopTopBar balance={balance} name={name} />

          <main id="main" className="app-canvas flex-1 pb-tabbar lg:pb-gutter">
            <div className="mx-auto w-full max-w-lg md:max-w-3xl lg:max-w-[1400px]">{children}</div>
          </main>
        </div>

        <Dock />
        <MobileAppMenu name={name} phone={phone} kycTier={kycTier} />
      </div>
    </AppProviders>
  );
}
