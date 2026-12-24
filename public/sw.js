/* DataGrid PWA cache.
 *
 * Only allowlisted public marketing pages and stable public static assets are
 * cached. Authenticated app/admin/auth pages and API responses are NEVER cached
 * so private user data cannot linger in Cache Storage on shared devices.
 */
const CACHE_PREFIX = "datagrid-";
const STATIC_CACHE = `${CACHE_PREFIX}static-v6`;
const PAGE_CACHE = `${CACHE_PREFIX}pages-v6`;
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
      "<!doctype html><title>DataGrid offline</title><meta name='viewport' content='width=device-width,initial-scale=1'><style>body{margin:0;min-height:100vh;box-sizing:border-box;padding:8px;display:flex;font-family:Archivo,system-ui,sans-serif;background:#e7ede6}main{flex:1;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;gap:40px;border-radius:26px;padding:28px 24px;background:#0b2e1f;color:#fff}svg{width:72px}h1{font-size:clamp(40px,11vw,80px);line-height:1;letter-spacing:-.04em;margin:0 0 14px}p{color:#a8cbb9;font-size:18px;line-height:1.5;margin:0 0 28px}a{display:inline-block;background:#ffb11a;color:#07170f;text-decoration:none;font-weight:700;padding:17px 26px;border-radius:14px}</style><main><svg viewBox='0 0 304 304' aria-hidden='true' fill='#fff'><rect width='140' height='140' rx='30'/><rect x='164' width='140' height='140' rx='30'/><rect y='164' width='140' height='140' rx='30'/><rect x='164' y='164' width='140' height='140' rx='30' fill='#ffb11a'/></svg><div><h1>You are offline</h1><p>Check your internet connection, then try again.</p><a href=''>Try again</a></div></main>",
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
