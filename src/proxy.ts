import { NextResponse, type NextRequest } from "next/server";
import {
  APP_ORIGIN,
  AUTH_ORIGIN,
  MARKETING_ORIGIN,
  classifyHost,
  isClientAppPath,
  isSubdomainRoutingActive,
  isTrustedCustomerOrigin,
  matchesPrefix,
  normalizeHostname,
} from "@/lib/domains";
import { ASKED_PATH_HEADER, rememberCookie } from "@/lib/after-login";

/**
 * Site-wide pause. When HOSTING_PAUSED is "1" / "true" / "on",
 * every matched request (pages + APIs) gets a 503 response.
 * Turn off: HOSTING_PAUSED=0 (or unset) and restart / redeploy.
 */
function hostingPaused(): boolean {
  const raw = (process.env.HOSTING_PAUSED || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "on" || raw === "yes";
}

const PAUSED_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>DataGrid is paused</title>
  <style>
    body { margin: 0; min-height: 100vh; box-sizing: border-box; padding: 8px; display: flex; background: #e7ede6; font-family: Archivo, system-ui, sans-serif; }
    main { flex: 1; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; gap: 40px; padding: 28px 24px; border-radius: 26px; background: #0b2e1f; color: #fff; }
    svg { width: 72px; }
    h1 { margin: 0 0 14px; font-size: clamp(40px, 11vw, 80px); line-height: 1; letter-spacing: -0.04em; }
    p { margin: 0; font-size: 18px; line-height: 1.5; color: #a8cbb9; }
  </style>
</head>
<body>
  <main>
    <svg viewBox="0 0 304 304" aria-hidden="true" fill="#fff"><rect width="140" height="140" rx="30"/><rect x="164" width="140" height="140" rx="30"/><rect y="164" width="140" height="140" rx="30"/><rect x="164" y="164" width="140" height="140" rx="30" fill="#ffb11a"/></svg>
    <div>
      <h1>DataGrid is paused</h1>
      <p>We will be back soon.</p>
    </div>
  </main>
</body>
</html>`;

const ADMIN_SHORTHAND_PREFIXES = [
  "/analytics",
  "/transactions",
  "/users",
  "/wallets",
  "/providers",
  "/gateways",
  "/services",
  "/rates",
  "/disputes",
  "/integrations",
  "/audit",
  "/team",
  "/settings",
];

const MARKETING_ONLY_PREFIXES = [
  "/about",
  "/support",
  "/rates",
  "/legal",
  "/privacy",
  "/terms",
  "/delete-account",
];

function isMarketingOnlyPath(pathname: string): boolean {
  return MARKETING_ONLY_PREFIXES.some((p) => matchesPrefix(pathname, p));
}

function isAdminAllowedApi(pathname: string): boolean {
  return (
    matchesPrefix(pathname, "/api/admin") ||
    matchesPrefix(pathname, "/api/auth/admin") ||
    matchesPrefix(pathname, "/api/realtime") ||
    matchesPrefix(pathname, "/api/receipts") ||
    pathname === "/api/health"
  );
}

function isAdminRoutePath(pathname: string): boolean {
  return (
    matchesPrefix(pathname, "/admin") ||
    matchesPrefix(pathname, "/auth/admin") ||
    matchesPrefix(pathname, "/api/admin") ||
    matchesPrefix(pathname, "/api/auth/admin")
  );
}

function jsonNotFound() {
  return NextResponse.json(
    { error: "Not found" },
    {
      status: 404,
      headers: {
        "cache-control": "no-store",
        "x-robots-tag": "noindex, nofollow",
      },
    }
  );
}

function disallowRobotsTxt() {
  return new NextResponse("User-agent: *\nDisallow: /\n", {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}

function attachCustomerCors(
  res: NextResponse,
  origin: string | null
): NextResponse {
  res.headers.append("vary", "Origin");
  if (origin && isTrustedCustomerOrigin(origin)) {
    res.headers.set("access-control-allow-origin", origin);
    res.headers.set("access-control-allow-credentials", "true");
    res.headers.set(
      "access-control-allow-methods",
      "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    );
    res.headers.set(
      "access-control-allow-headers",
      "Content-Type, Authorization, X-API-Key, Idempotency-Key"
    );
    res.headers.set("access-control-max-age", "86400");
  }
  return res;
}

function resolveOriginForLocalSubdomain(
  rawHost: string,
  subdomain: "app" | "auth" | "main",
  prodFallback: string
): string {
  const hostname = normalizeHostname(rawHost);
  if (hostname.endsWith(".localhost")) {
    const port = rawHost.includes(":") ? `:${rawHost.split(":")[1]}` : "";
    return subdomain === "main"
      ? `http://localhost${port}`
      : `http://${subdomain}.localhost${port}`;
  }
  return prodFallback;
}

/** On to the page. The app's layout learns which one, and sign-in remembers where to go after. */
function toPage(request: NextRequest): NextResponse {
  const { pathname, search, searchParams } = request.nextUrl;
  const headers = new Headers(request.headers);
  headers.delete(ASKED_PATH_HEADER);
  if (isClientAppPath(pathname)) headers.set(ASKED_PATH_HEADER, pathname + search);
  const res = NextResponse.next({ request: { headers } });

  if (matchesPrefix(pathname, "/login") || matchesPrefix(pathname, "/signup")) {
    const cookie = rememberCookie(searchParams.get("next"), process.env.NODE_ENV === "production");
    if (cookie) res.headers.append("set-cookie", cookie);
  }
  return res;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (hostingPaused()) {
    if (pathname.startsWith("/api/") || pathname.startsWith("/v1/")) {
      return NextResponse.json(
        { error: "Service temporarily paused" },
        {
          status: 503,
          headers: {
            "cache-control": "no-store, no-cache, must-revalidate",
            "retry-after": "3600",
          },
        }
      );
    }

    return new NextResponse(PAUSED_HTML, {
      status: 503,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store, no-cache, must-revalidate",
        "retry-after": "3600",
      },
    });
  }

  const rawHost =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.host;
  const zone = classifyHost(rawHost);
  const origin = request.headers.get("origin");

  // -------------------------------------------------------------------------
  // 1. ISOLATED ADMIN SUBDOMAIN (`admin.datagrid-ng.com`)
  // -------------------------------------------------------------------------
  if (zone === "admin") {
    if (pathname === "/robots.txt") return disallowRobotsTxt();

    if (pathname.startsWith("/api/")) {
      if (!isAdminAllowedApi(pathname)) {
        return jsonNotFound();
      }
      const res = NextResponse.next();
      res.headers.set("x-robots-tag", "noindex, nofollow, noarchive");
      return res;
    }

    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/admin";
      const res = NextResponse.rewrite(url);
      res.headers.set("x-robots-tag", "noindex, nofollow, noarchive");
      return res;
    }

    if (pathname === "/login") {
      const url = request.nextUrl.clone();
      url.pathname = "/auth/admin";
      const res = NextResponse.rewrite(url);
      res.headers.set("x-robots-tag", "noindex, nofollow, noarchive");
      return res;
    }

    if (
      matchesPrefix(pathname, "/admin") ||
      matchesPrefix(pathname, "/auth/admin")
    ) {
      const res = NextResponse.next();
      res.headers.set("x-robots-tag", "noindex, nofollow, noarchive");
      return res;
    }

    if (ADMIN_SHORTHAND_PREFIXES.some((p) => matchesPrefix(pathname, p))) {
      const url = request.nextUrl.clone();
      url.pathname = `/admin${pathname}`;
      const res = NextResponse.rewrite(url);
      res.headers.set("x-robots-tag", "noindex, nofollow, noarchive");
      return res;
    }

    // Any consumer/marketing path on admin host redirects cleanly back to admin home.
    return NextResponse.redirect(new URL("/", request.url), 307);
  }

  // -------------------------------------------------------------------------
  // 2. DEDICATED AUTH SUBDOMAIN (`auth.datagrid-ng.com`)
  // -------------------------------------------------------------------------
  if (zone === "auth") {
    if (pathname === "/robots.txt") return disallowRobotsTxt();

    // Never expose admin routes on auth subdomain.
    if (isAdminRoutePath(pathname)) {
      return pathname.startsWith("/api/")
        ? jsonNotFound()
        : new NextResponse(null, { status: 404 });
    }

    if (pathname.startsWith("/api/")) {
      if (request.method === "OPTIONS") {
        return attachCustomerCors(new NextResponse(null, { status: 204 }), origin);
      }
      if (
        !matchesPrefix(pathname, "/api/auth") &&
        pathname !== "/api/health"
      ) {
        return jsonNotFound();
      }
      const res = NextResponse.next();
      res.headers.set("x-robots-tag", "noindex, nofollow");
      return attachCustomerCors(res, origin);
    }

    if (pathname === "/") {
      return NextResponse.redirect(
        new URL(`/login${search}`, request.url),
        307
      );
    }

    if (
      matchesPrefix(pathname, "/login") ||
      matchesPrefix(pathname, "/signup") ||
      matchesPrefix(pathname, "/legal") ||
      pathname === "/privacy" ||
      pathname === "/terms"
    ) {
      const res = toPage(request);
      res.headers.set("x-robots-tag", "noindex, nofollow");
      return res;
    }

    if (isClientAppPath(pathname)) {
      const appOrigin = resolveOriginForLocalSubdomain(
        rawHost,
        "app",
        APP_ORIGIN
      );
      return NextResponse.redirect(
        new URL(`${pathname}${search}`, appOrigin),
        307
      );
    }

    const marketingOrigin = resolveOriginForLocalSubdomain(
      rawHost,
      "main",
      MARKETING_ORIGIN
    );
    return NextResponse.redirect(
      new URL(`${pathname}${search}`, marketingOrigin),
      307
    );
  }

  // -------------------------------------------------------------------------
  // 3. DEDICATED API SUBDOMAIN (`api.datagrid-ng.com`)
  // -------------------------------------------------------------------------
  if (zone === "api") {
    if (pathname === "/robots.txt") return disallowRobotsTxt();

    // Admin APIs and pages stay strictly isolated on admin.datagrid-ng.com.
    if (isAdminRoutePath(pathname)) {
      return jsonNotFound();
    }

    if (request.method === "OPTIONS") {
      return attachCustomerCors(new NextResponse(null, { status: 204 }), origin);
    }

    if (pathname === "/") {
      const res = NextResponse.json(
        {
          service: "DataGrid API",
          status: "operational",
          version: "v1",
          endpoints: {
            health: "/health",
            data: "/v1/data",
            airtime: "/v1/airtime",
            status: "/v1/status",
          },
        },
        {
          status: 200,
          headers: {
            "cache-control": "no-store",
            "x-robots-tag": "noindex, nofollow",
          },
        }
      );
      return attachCustomerCors(res, origin);
    }

    if (pathname === "/health") {
      const url = request.nextUrl.clone();
      url.pathname = "/api/health";
      const res = NextResponse.rewrite(url);
      res.headers.set("x-robots-tag", "noindex, nofollow");
      return attachCustomerCors(res, origin);
    }

    if (matchesPrefix(pathname, "/v1")) {
      const url = request.nextUrl.clone();
      url.pathname = `/api/public${pathname}`;
      const res = NextResponse.rewrite(url);
      res.headers.set("x-robots-tag", "noindex, nofollow");
      return attachCustomerCors(res, origin);
    }

    if (matchesPrefix(pathname, "/webhooks")) {
      const url = request.nextUrl.clone();
      url.pathname = `/api${pathname}`;
      const res = NextResponse.rewrite(url);
      res.headers.set("x-robots-tag", "noindex, nofollow");
      return res;
    }

    if (pathname.startsWith("/api/")) {
      const res = NextResponse.next();
      res.headers.set("x-robots-tag", "noindex, nofollow");
      return attachCustomerCors(res, origin);
    }

    return jsonNotFound();
  }

  // -------------------------------------------------------------------------
  // 4. DEDICATED CLIENT APP SUBDOMAIN (`app.datagrid-ng.com`)
  // -------------------------------------------------------------------------
  if (zone === "app") {
    if (pathname === "/robots.txt") return disallowRobotsTxt();

    // Never expose admin on client app subdomain.
    if (isAdminRoutePath(pathname)) {
      return pathname.startsWith("/api/")
        ? jsonNotFound()
        : new NextResponse(null, { status: 404 });
    }

    if (pathname.startsWith("/api/")) {
      const res = NextResponse.next();
      res.headers.set("x-robots-tag", "noindex, nofollow");
      return res;
    }

    if (pathname === "/") {
      return NextResponse.redirect(
        new URL(`/dashboard${search}`, request.url),
        307
      );
    }

    if (
      matchesPrefix(pathname, "/login") ||
      matchesPrefix(pathname, "/signup")
    ) {
      const authOrigin = resolveOriginForLocalSubdomain(
        rawHost,
        "auth",
        AUTH_ORIGIN
      );
      return NextResponse.redirect(
        new URL(`${pathname}${search}`, authOrigin),
        307
      );
    }

    if (pathname === "/support" || pathname.startsWith("/support/")) {
      return NextResponse.redirect(
        new URL(`/help${search}`, request.url),
        307
      );
    }

    if (isMarketingOnlyPath(pathname)) {
      const marketingOrigin = resolveOriginForLocalSubdomain(
        rawHost,
        "main",
        MARKETING_ORIGIN
      );
      return NextResponse.redirect(
        new URL(`${pathname}${search}`, marketingOrigin),
        307
      );
    }

    const res = toPage(request);
    res.headers.set("x-robots-tag", "noindex, nofollow");
    return res;
  }

  // -------------------------------------------------------------------------
  // 5. PUBLIC MARKETING SITE (`www.datagrid-ng.com` / `datagrid-ng.com`)
  // -------------------------------------------------------------------------
  if (zone === "main" && isSubdomainRoutingActive()) {
    // Hide admin completely from the marketing domain.
    if (isAdminRoutePath(pathname)) {
      return pathname.startsWith("/api/")
        ? jsonNotFound()
        : new NextResponse(null, { status: 404 });
    }

    // Redirect login/signup to auth.datagrid-ng.com.
    if (
      matchesPrefix(pathname, "/login") ||
      matchesPrefix(pathname, "/signup")
    ) {
      return NextResponse.redirect(
        new URL(`${pathname}${search}`, AUTH_ORIGIN),
        307
      );
    }

    // Redirect authenticated client app routes to app.datagrid-ng.com.
    if (isClientAppPath(pathname)) {
      return NextResponse.redirect(
        new URL(`${pathname}${search}`, APP_ORIGIN),
        307
      );
    }
  }

  return toPage(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon|apple-touch-icon.png|opengraph-image|icons/|media/|brand/|manifest.webmanifest|sw.js).*)",
  ],
};
