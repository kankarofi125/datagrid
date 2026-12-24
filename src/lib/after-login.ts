import { isClientAppPath } from "@/lib/domains";

/**
 * Where a customer was going when sign-in got in the way, such as a plan picked from the
 * public price list. It travels in the address of the login page, and from there in a cookie:
 * sign-in can take several pages and a visit to Google before it is done.
 */

export const APP_HOME = "/dashboard";
/** The proxy tells the app's layout which page was asked for. A layout cannot see that itself. */
export const ASKED_PATH_HEADER = "x-dg-asked-path";

const COOKIE = "dg_next";
const KEEP_SECONDS = 30 * 60;
const MAX_LENGTH = 300;
const HERE = "https://app.invalid";

/** The path if it is a page of the app, else null. Anyone can write the link to our login page. */
export function appPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > MAX_LENGTH) return null;
  if (!/^\/(?!\/)/.test(raw) || /[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  try {
    const url = new URL(raw, HERE);
    return url.origin === HERE && isClientAppPath(url.pathname) ? url.pathname + url.search : null;
  } catch {
    return null;
  }
}

export function loginPathTo(raw: unknown, query: Record<string, string> = {}): string {
  const path = appPath(raw);
  const params = new URLSearchParams(query);
  if (path && path !== APP_HOME) params.set("next", path);
  return params.size ? `/login?${params}` : "/login";
}

/** Sent along with the login or sign-up page whose address asks for it (proxy.ts). */
export function rememberCookie(raw: unknown, secure: boolean): string | null {
  const path = appPath(raw);
  if (!path) return null;
  const parts = [`${COOKIE}=${encodeURIComponent(path)}`, "path=/", `max-age=${KEEP_SECONDS}`, "samesite=lax"];
  return [...parts, ...(secure ? ["secure"] : [])].join("; ");
}

export const forgetCookie = () => `${COOKIE}=; path=/; max-age=0; samesite=lax`;

export function pathInCookies(cookies: string | null): string | null {
  const saved = (cookies ?? "").split("; ").find((pair) => pair.startsWith(`${COOKIE}=`));
  try {
    return appPath(decodeURIComponent(saved?.slice(COOKIE.length + 1) ?? ""));
  } catch {
    return null;
  }
}

/** Once signed in: where to go now. It is good for one time. */
export function takeAppPath(): string {
  const path = pathInCookies(document.cookie);
  document.cookie = forgetCookie();
  return path ?? APP_HOME;
}
