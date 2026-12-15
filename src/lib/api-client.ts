import {
  API_ORIGIN,
  classifyHost,
  isSubdomainRoutingActive,
} from "@/lib/domains";

const SAME_ORIGIN_ONLY_PREFIXES = [
  "/api/admin",
  "/api/auth/admin",
  "/api/auth/google",
  "/api/auth/session/continue",
];

function isSameOriginOnlyApi(pathname: string): boolean {
  return SAME_ORIGIN_ONLY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Resolve a relative `/api/...` path for browser calls.
 *
 * - On `www.datagrid-ng.com` / `datagrid-ng.com` / `auth.datagrid-ng.com` when
 *   `NEXT_PUBLIC_SUBDOMAINS_ACTIVE=true`, customer API calls route to
 *   `https://api.datagrid-ng.com/api/...` with `credentials: "include"`.
 * - Admin calls (`/api/admin/*`, `/api/auth/admin/*`, or anything on
 *   `admin.datagrid-ng.com`) and Google OAuth redirects ALWAYS remain same-origin.
 */
export function resolveClientApiUrl(path: string): {
  url: string;
  crossOrigin: boolean;
} {
  if (!path.startsWith("/api/") && path !== "/api") {
    return { url: path, crossOrigin: false };
  }
  if (typeof window === "undefined") {
    return { url: path, crossOrigin: false };
  }
  if (!isSubdomainRoutingActive()) {
    return { url: path, crossOrigin: false };
  }
  const zone = classifyHost(window.location.host);
  if (zone !== "main" && zone !== "app" && zone !== "auth") {
    return { url: path, crossOrigin: false };
  }
  const pathname = path.split("?")[0] || path;
  if (isSameOriginOnlyApi(pathname)) {
    return { url: path, crossOrigin: false };
  }
  return {
    url: `${API_ORIGIN}${path}`,
    crossOrigin: true,
  };
}
