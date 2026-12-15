"use client";

import { NotificationsProvider } from "@/components/layout/NotificationsProvider";
import { RealtimeProvider } from "@/components/realtime/RealtimeProvider";

/**
 * Client providers for authenticated app shell.
 * channel "me" resolves to the logged-in user on the SSE/WS ticket endpoints.
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <RealtimeProvider channel="me">
      <NotificationsProvider>{children}</NotificationsProvider>
    </RealtimeProvider>
  );
}

export function AdminProviders({ children }: { children: React.ReactNode }) {
  return (
    <RealtimeProvider channel="admin:ops">
      <NotificationsProvider
        endpoint="/api/admin/notifications"
        channel="admin:ops"
      >
        {children}
      </NotificationsProvider>
    </RealtimeProvider>
  );
}
