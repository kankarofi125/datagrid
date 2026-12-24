/* DataGrid PWA cache.
 *
 * Only allowlisted public marketing pages and stable public static assets are
 * cached. Authenticated app/admin/auth pages and API responses are NEVER cached
 * so private user data cannot linger in Cache Storage on shared devices.
 */
const CACHE_PREFIX = "datagrid-";
const STATIC_CACHE = `${CACHE_PREFIX}static-v5`;
const PAGE_CACHE = `${CACHE_PREFIX}pages-v5`;
const PRECACHE = [
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

const PUBLIC_PAGE_EXACT = new Set([
  "/",
  "/rates",
  "/about",
  "/privacy",
  "/terms",
  "/support",
]);

function isPublicPage(pathname) {
  if (PUBLIC_PAGE_EXACT.has(pathname)) return true;
  if (/^\/rates\/(?:mtn|airtel|glo|9mobile)\/?$/i.test(pathname)) return true;
  return false;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter(
              (name) =>
                name.startsWith(CACHE_PREFIX) &&
                name !== STATIC_CACHE &&
                name !== PAGE_CACHE
            )
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_CACHES") {
    event.waitUntil(caches.delete(PAGE_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API/RSC responses and hashed Next.js assets manage their own caching.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/_next/") ||
    url.pathname === "/sw.js"
  ) {
    return;
  }

  if (request.mode === "navigate") {
    // Only cache allowlisted public marketing pages; never cache private routes.
    if (isPublicPage(url.pathname)) {
      event.respondWith(networkFirstPublicPage(request));
    }
    return;
  }

  if (isStablePublicAsset(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});

function isCacheablePublicResponse(response) {
  if (!response || !response.ok) return false;
  const cc = (response.headers.get("cache-control") || "").toLowerCase();
  if (cc.includes("private") || cc.includes("no-store")) return false;
  return true;
}

async function networkFirstPublicPage(request) {
  const cache = await caches.open(PAGE_CACHE);

  try {
    const response = await fetch(request);
    if (isCacheablePublicResponse(response)) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;

    return new Response(
      "<!doctype html><title>DataGrid offline</title><meta name='viewport' content='width=device-width,initial-scale=1'><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:Poppins,system-ui,sans-serif;background:#f9f8fa;color:#0c1b2e;text-align:center;padding:24px;box-sizing:border-box}main{max-width:340px;background:#fff;border:1px solid #e7e8ea;border-radius:20px;padding:32px 24px}h1{font-size:22px;margin:0 0 8px}p{color:#55616f;margin:0 0 24px;line-height:1.6}a{display:block;background:#e0221e;color:#fff;text-decoration:none;font-weight:600;padding:14px;border-radius:12px}</style><main><img src='/icons/icon-192.png' alt='DataGrid' width='48' height='48' style='border-radius:12px;margin-bottom:16px'><h1>You are offline</h1><p>Check your internet connection, then try again.</p><a href=''>Try again</a></main>",
      {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }
    );
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);

  const update = fetch(request)
    .then(async (response) => {
      if (isCacheablePublicResponse(response)) {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => cached);

  return cached || update;
}

function isStablePublicAsset(pathname) {
  return (
    pathname === "/manifest.webmanifest" ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/media/") ||
    /\.(?:avif|gif|ico|jpe?g|png|svg|webm|webp)$/i.test(pathname)
  );
}
