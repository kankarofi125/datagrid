/**
 * Centralized multi-subdomain architecture for DataGrid Nigeria.
 *
 * Host topology in production:
 * - Main customer app & marketing : https://www.datagrid-ng.com (and apex datagrid-ng.com)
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

export const APP_HOST = `www.${ROOT_DOMAIN}`;
export const AUTH_HOST = `auth.${ROOT_DOMAIN}`;
export const API_HOST = `api.${ROOT_DOMAIN}`;
export const ADMIN_HOST = `admin.${ROOT_DOMAIN}`;

export const APP_ORIGIN = `https://${APP_HOST}`;
export const APEX_ORIGIN = `https://${ROOT_DOMAIN}`;
export const AUTH_ORIGIN = `https://${AUTH_HOST}`;
export const API_ORIGIN = `https://${API_HOST}`;
export const ADMIN_ORIGIN = `https://${ADMIN_HOST}`;

/**
 * Outbound cross-subdomain enforcement flag.
 *
 * - Inbound subdomain handling (`admin.`, `auth.`, `api.`) is ALWAYS active so
 *   all three subdomains work immediately the second DNS propagates.
 * - Outbound redirects from `www.datagrid-ng.com` -> `auth.datagrid-ng.com`,
 *   hiding `/admin` on `www.datagrid-ng.com`, and browser `fetch` routing to
 *   `api.datagrid-ng.com` activate as soon as `NEXT_PUBLIC_SUBDOMAINS_ACTIVE=true`
 *   so live customers suffer zero downtime while DNS records are being added.
 */
export function isSubdomainRoutingActive(): boolean {
  const raw = (process.env.NEXT_PUBLIC_SUBDOMAINS_ACTIVE || "")
    .trim()
    .toLowerCase();
  return raw === "true" || raw === "1" || raw === "on";
}

export type HostZone = "main" | "auth" | "api" | "admin" | "local";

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
  if (hostname === ROOT_DOMAIN || hostname === APP_HOST) return "main";

  return "local";
}

/** True when hostname belongs to the production root domain or any subdomain of it. */
export function isRootDomainHost(rawHost: string | null | undefined): boolean {
  const hostname = normalizeHostname(rawHost);
  return hostname === ROOT_DOMAIN || hostname.endsWith(`.${ROOT_DOMAIN}`);
}

/**
 * Shared cookie domain for customer sessions (`dg_user_session`) so logging in
 * on `auth.datagrid-ng.com` immediately authenticates `www.datagrid-ng.com` and
 * `api.datagrid-ng.com`.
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
  APP_ORIGIN,
  APEX_ORIGIN,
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
 * Resolve the canonical Main App URL for a relative path (e.g. "/dashboard").
 * When the current host is `auth.datagrid-ng.com`, returns `https://www.datagrid-ng.com/dashboard`.
 * When running locally or on preview, preserves the relative path.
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
  if (zone === "auth" || zone === "api" || zone === "admin") {
    const hostname = normalizeHostname(host);
    if (hostname.endsWith(".localhost")) {
      const port = host?.includes(":") ? `:${host.split(":")[1]}` : "";
      return `http://localhost${port}${path}`;
    }
    return `${APP_ORIGIN}${path}`;
  }
  return path;
}

/**
 * Resolve the Auth portal URL for a relative auth path (e.g. "/login", "/signup").
 * Redirects to `https://auth.datagrid-ng.com/...` when on `www.datagrid-ng.com`
 * and subdomain routing is active; otherwise keeps relative path.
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
  if (zone === "auth") return path;
  if (zone === "main" && isSubdomainRoutingActive()) {
    return `${AUTH_ORIGIN}${path}`;
  }
  if (zone === "admin") {
    return isSubdomainRoutingActive() ? `${AUTH_ORIGIN}${path}` : `${APP_ORIGIN}${path}`;
  }
  return path;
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
