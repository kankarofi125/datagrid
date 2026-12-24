/**
 * Centralized multi-subdomain architecture for DataGrid.
 *
 * Host topology in production:
 * - Public marketing website      : https://www.datagrid-ng.com (and apex datagrid-ng.com)
 * - Main client web app           : https://app.datagrid-ng.com
 * - Dedicated customer auth       : https://auth.datagrid-ng.com
 * - Dedicated API host            : https://api.datagrid-ng.com
 * - Isolated Admin ERP            : https://admin.datagrid-ng.com
 *
 * Local development (`localhost`, `127.0.0.1`) and Vercel preview (`*.vercel.app`)
 * run in unified `"local"` mode while still keeping `dg_admin_session` and
 * `dg_user_session` strictly separated.
 */

export const ROOT_DOMAIN = (
  process.env.NEXT_PUBLIC_ROOT_DOMAIN || "datagrid-ng.com"
)
  .trim()
  .toLowerCase();

export const MARKETING_HOST = `www.${ROOT_DOMAIN}`;
export const APP_HOST = `app.${ROOT_DOMAIN}`;
export const AUTH_HOST = `auth.${ROOT_DOMAIN}`;
export const API_HOST = `api.${ROOT_DOMAIN}`;
export const ADMIN_HOST = `admin.${ROOT_DOMAIN}`;

export const MARKETING_ORIGIN = `https://${MARKETING_HOST}`;
export const APEX_ORIGIN = `https://${ROOT_DOMAIN}`;
export const APP_ORIGIN = `https://${APP_HOST}`;
export const AUTH_ORIGIN = `https://${AUTH_HOST}`;
export const API_ORIGIN = `https://${API_HOST}`;
export const ADMIN_ORIGIN = `https://${ADMIN_HOST}`;

/**
 * Outbound cross-subdomain enforcement flag.
 * Set `NEXT_PUBLIC_SUBDOMAINS_ACTIVE=true` in Production once DNS is verified.
 */
export function isSubdomainRoutingActive(): boolean {
  const raw = (process.env.NEXT_PUBLIC_SUBDOMAINS_ACTIVE || "")
    .trim()
    .toLowerCase();
  return raw === "true" || raw === "1" || raw === "on";
}

export type HostZone = "main" | "app" | "auth" | "api" | "admin" | "local";

/** Pages of the signed-in app. */
const CLIENT_APP_PREFIXES = [
  "/dashboard",
  "/wallet",
  "/buy",
  "/history",
  "/schedules",
  "/referrals",
  "/agent",
  "/settings",
  "/analytics",
  "/services",
  "/help",
];

export function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isClientAppPath(pathname: string): boolean {
  return CLIENT_APP_PREFIXES.some((p) => matchesPrefix(pathname, p));
}

/** Strip port and lowercase a Host / X-Forwarded-Host header value. */
export function normalizeHostname(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  const first = rawHost.split(",")[0]?.trim().toLowerCase() || "";
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    return end > 0 ? first.slice(0, end + 1) : first;
  }
  return first.replace(/:\d+$/, "");
}

export function classifyHost(rawHost: string | null | undefined): HostZone {
  const hostname = normalizeHostname(rawHost);
  if (!hostname) return "local";

  if (hostname === ADMIN_HOST || hostname === "admin.localhost") return "admin";
  if (hostname === AUTH_HOST || hostname === "auth.localhost") return "auth";
  if (hostname === API_HOST || hostname === "api.localhost") return "api";
  if (hostname === APP_HOST || hostname === "app.localhost") return "app";
  if (hostname === ROOT_DOMAIN || hostname === MARKETING_HOST) return "main";

  return "local";
}

/** True when hostname belongs to the production root domain or any subdomain of it. */
export function isRootDomainHost(rawHost: string | null | undefined): boolean {
  const hostname = normalizeHostname(rawHost);
  return hostname === ROOT_DOMAIN || hostname.endsWith(`.${ROOT_DOMAIN}`);
}

/**
 * Shared cookie domain for customer sessions (`dg_user_session`) so logging in
 * on `auth.datagrid-ng.com` immediately authenticates `app.datagrid-ng.com`,
 * `www.datagrid-ng.com`, and `api.datagrid-ng.com`.
 *
 * NOTE: Admin sessions (`dg_admin_session`) MUST NEVER use a shared Domain;
 * they are always host-only on `admin.datagrid-ng.com`.
 */
export function getUserCookieDomain(
  rawHost: string | null | undefined
): string | undefined {
  return isRootDomainHost(rawHost) ? `.${ROOT_DOMAIN}` : undefined;
}

/** Allowed browser Origins for customer/API CORS & CSRF checks (NEVER includes admin). */
export const TRUSTED_APP_ORIGINS = new Set<string>([
  MARKETING_ORIGIN,
  APEX_ORIGIN,
  APP_ORIGIN,
  AUTH_ORIGIN,
  API_ORIGIN,
]);

export function isTrustedCustomerOrigin(
  origin: string | null | undefined
): boolean {
  if (!origin) return false;
  try {
    const normalized = new URL(origin).origin;
    if (TRUSTED_APP_ORIGINS.has(normalized)) return true;
    if (process.env.NODE_ENV !== "production") {
      const u = new URL(normalized);
      if (
        u.hostname === "localhost" ||
        u.hostname === "127.0.0.1" ||
        u.hostname.endsWith(".localhost")
      ) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Resolve the canonical Client App URL for a relative app path (e.g. "/dashboard", "/wallet").
 * Routes to `https://app.datagrid-ng.com/...` from auth/marketing/api/admin hosts when subdomains are active.
 */
export function resolveAppDestination(
  relativePath: string,
  rawHost?: string | null
): string {
  const path = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
  const host =
    rawHost !== undefined
      ? rawHost
      : typeof window !== "undefined"
        ? window.location.host
        : "";
  const zone = classifyHost(host);
  if (zone === "app" || zone === "local") return path;

  const hostname = normalizeHostname(host);
  if (hostname.endsWith(".localhost")) {
    const port = host?.includes(":") ? `:${host.split(":")[1]}` : "";
    return `http://app.localhost${port}${path}`;
  }
  if (isSubdomainRoutingActive()) {
    return `${APP_ORIGIN}${path}`;
  }
  return zone === "main" ? path : `${MARKETING_ORIGIN}${path}`;
}

/**
 * Resolve the canonical Marketing Website URL for a public path (e.g. "/", "/support", "/rates").
 */
export function resolveMarketingDestination(
  relativePath = "/",
  rawHost?: string | null
): string {
  const path = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
  const host =
    rawHost !== undefined
      ? rawHost
      : typeof window !== "undefined"
        ? window.location.host
        : "";
  const zone = classifyHost(host);
  if (zone === "main" || zone === "local") return path;

  const hostname = normalizeHostname(host);
  if (hostname.endsWith(".localhost")) {
    const port = host?.includes(":") ? `:${host.split(":")[1]}` : "";
    return `http://localhost${port}${path}`;
  }
  return `${MARKETING_ORIGIN}${path}`;
}

/**
 * Link target from the public website to a sign-in or app page. With subdomains
 * on it is the full address, so the browser goes straight there instead of
 * prefetching a redirect to another origin, which it would block.
 */
export function siteHref(path: string): string {
  if (!isSubdomainRoutingActive()) return path;
  return `${/^\/(login|signup)\b/.test(path) ? AUTH_ORIGIN : APP_ORIGIN}${path}`;
}

/**
 * Absolute Client App URL for server-generated payment callbacks and transactional email links.
 */
export function appAbsoluteUrl(relativePath = "/dashboard"): string {
  const path = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
  if (isSubdomainRoutingActive()) {
    return `${APP_ORIGIN}${path}`;
  }
  const fallbackOrigin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || MARKETING_ORIGIN;
  try {
    return new URL(path, `${new URL(fallbackOrigin).origin}/`).toString();
  } catch {
    return `${MARKETING_ORIGIN}${path}`;
  }
}

/**
 * Absolute API host URL for server-registered webhooks (e.g. https://api.datagrid-ng.com/webhooks/payrant).
 */
export function apiAbsoluteUrl(relativePath = "/health"): string {
  const path = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
  if (isSubdomainRoutingActive()) {
    return `${API_ORIGIN}${path}`;
  }
  const apiPath = path.startsWith("/api/") ? path : `/api${path}`;
  return appAbsoluteUrl(apiPath);
}

/**
 * Resolve the Auth portal URL for a relative auth path (e.g. "/login", "/signup").
 */
export function resolveAuthDestination(
  relativePath: string,
  rawHost?: string | null
): string {
  const path = relativePath.startsWith("/") ? relativePath : `/${relativePath}`;
  const host =
    rawHost !== undefined
      ? rawHost
      : typeof window !== "undefined"
        ? window.location.host
        : "";
  const zone = classifyHost(host);
  if (zone === "auth" || zone === "local") return path;

  const hostname = normalizeHostname(host);
  if (hostname.endsWith(".localhost")) {
    const port = host?.includes(":") ? `:${host.split(":")[1]}` : "";
    return `http://auth.localhost${port}${path}`;
  }
  if (isSubdomainRoutingActive()) {
    return `${AUTH_ORIGIN}${path}`;
  }
  return zone === "admin" ? `${MARKETING_ORIGIN}${path}` : path;
}

/**
 * Resolve the Admin login path for the current host.
 * On `admin.datagrid-ng.com`, admin login is at `/login` (clean URL).
 * On localhost/preview, admin login stays at `/auth/admin`.
 */
export function resolveAdminLoginPath(
  rawHost?: string | null,
  query = ""
): string {
  const host =
    rawHost !== undefined
      ? rawHost
      : typeof window !== "undefined"
        ? window.location.host
        : "";
  const base = classifyHost(host) === "admin" ? "/login" : "/auth/admin";
  if (!query) return base;
  return `${base}${query.startsWith("?") ? query : `?${query}`}`;
}

/**
 * Resolve the Admin home path for the current host.
 * On `admin.datagrid-ng.com`, `/` maps directly to the Control Room.
 */
export function resolveAdminHomePath(rawHost?: string | null): string {
  const host =
    rawHost !== undefined
      ? rawHost
      : typeof window !== "undefined"
        ? window.location.host
        : "";
  return classifyHost(host) === "admin" ? "/" : "/admin";
}
