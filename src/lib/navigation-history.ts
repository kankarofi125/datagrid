"use client";

/**
 * Lightweight in-memory SPA navigation trail for Next.js App Router.
 *
 * Next.js 16 App Router writes `{ __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE }`
 * to `window.history.state` (it does NOT set `history.state.idx`), so relying on
 * `history.state.idx` fails on direct visits / mobile PWAs and `document.referrer`
 * can mistakenly bounce back to `auth.datagrid-ng.com/login`.
 */

const MAX_TRAIL = 50;
const trail: string[] = [];
let pendingPop = false;
let popListenerAttached = false;

const AUTH_PATH_PREFIXES = ["/login", "/signup", "/auth/"];

function isAuthPath(pathname: string): boolean {
  return AUTH_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  );
}

function ensurePopListener() {
  if (popListenerAttached || typeof window === "undefined") return;
  popListenerAttached = true;
  window.addEventListener("popstate", () => {
    pendingPop = true;
  });
}

export function recordNavigationPath(url: string) {
  if (typeof window === "undefined") return;
  ensurePopListener();

  if (trail.length === 0) {
    trail.push(url);
    pendingPop = false;
    return;
  }

  if (trail[trail.length - 1] === url) {
    pendingPop = false;
    return;
  }

  if (pendingPop) {
    pendingPop = false;
    if (trail.length >= 2 && trail[trail.length - 2] === url) {
      trail.pop();
      return;
    }
    const existingIdx = trail.lastIndexOf(url);
    if (existingIdx >= 0) {
      trail.splice(existingIdx + 1);
      return;
    }
  }

  trail.push(url);
  if (trail.length > MAX_TRAIL) {
    trail.splice(0, trail.length - MAX_TRAIL);
  }
}

type BrowserNavigationEntry = {
  url?: string | null;
};

type BrowserNavigationApi = {
  canGoBack?: boolean;
  currentEntry?: { index?: number } | null;
  entries?: () => BrowserNavigationEntry[];
};

function canGoBackViaNavigationApi(): boolean | null {
  if (typeof window === "undefined") return null;
  const nav = (window as Window & { navigation?: BrowserNavigationApi })
    .navigation;
  if (!nav || typeof nav.entries !== "function") return null;
  if (!nav.canGoBack) return false;

  const idx = nav.currentEntry?.index;
  if (typeof idx !== "number" || idx <= 0) return false;

  const entries = nav.entries();
  const prev = entries[idx - 1];
  if (!prev?.url) return false;

  try {
    const prevUrl = new URL(prev.url);
    if (prevUrl.origin !== window.location.origin) return false;
    if (isAuthPath(prevUrl.pathname)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns true when `router.back()` is guaranteed to navigate to a prior
 * non-auth page on the current app origin rather than exiting the app or
 * bouncing back to login.
 */
export function canSafelyGoBackInApp(): boolean {
  if (typeof window === "undefined") return false;

  // 1. Authoritative in-session SPA route trail
  if (trail.length > 1) {
    const prev = trail[trail.length - 2] || "";
    const prevPath = prev.split("?")[0] || "/";
    if (!isAuthPath(prevPath)) {
      return true;
    }
  }

  // 2. Modern browser Navigation API (Chrome / Edge / Android WebView)
  const navApiResult = canGoBackViaNavigationApi();
  if (navApiResult !== null) {
    return navApiResult;
  }

  // 3. Fallback for hard-refreshed deep pages on Safari/Firefox with same-origin referrer
  if (window.history.length > 1 && document.referrer) {
    try {
      const refUrl = new URL(document.referrer);
      if (
        refUrl.origin === window.location.origin &&
        !isAuthPath(refUrl.pathname)
      ) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}
