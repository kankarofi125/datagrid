/**
 * Purge cached private/page responses from the browser Cache Storage API on logout
 * or idle expiry (defense-in-depth alongside Clear-Site-Data and SW rules).
 */
export async function clearClientCaches(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const keys = await window.caches.keys();
    await Promise.all(
      keys
        .filter((name) => name.startsWith("datagrid-pages-"))
        .map((name) => window.caches.delete(name))
    );
  } catch {
    // Ignore storage access errors in restricted/private browsing contexts
  }
}
