import { clearClientCaches } from "@/lib/client-cache";

let logoutInFlight = false;

/**
 * Fast, reliable logout for both user and admin shells:
 * - Fires POST logout with keepalive + hard 2.5s abort timeout so UI never hangs
 * - Clears browser page caches in parallel
 * - Immediately replaces history to the target login page
 */
export async function performClientLogout(
  endpoint: "/api/auth/logout" | "/api/auth/admin/logout",
  redirectTo: "/login" | "/auth/admin"
): Promise<void> {
  if (logoutInFlight) return;
  logoutInFlight = true;

  const ctrl = new AbortController();
  const timeout = window.setTimeout(() => ctrl.abort(), 2500);

  try {
    await Promise.allSettled([
      fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        cache: "no-store",
        signal: ctrl.signal,
      }),
      clearClientCaches(),
    ]);
  } finally {
    window.clearTimeout(timeout);
    window.location.replace(redirectTo);
  }
}
