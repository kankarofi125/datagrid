import { BROWSER_BAR } from "@/lib/brand-colors";
import { ROOT_DOMAIN } from "@/lib/domains";

/**
 * Light, dark, or whatever the device uses.
 *
 * The choice is a cookie for the whole domain, so the website, sign-in, app and
 * admin addresses agree on it. Only the browser reads it: the server sends every
 * page in light, which keeps the public pages cacheable, and THEME_SCRIPT corrects
 * the page before it is first painted.
 */
export type ThemeChoice = "light" | "dark" | "auto";

const COOKIE = "dg_theme";
const EVENT = "dg-theme";
const DEVICE_DARK = "(prefers-color-scheme: dark)";
const BAR_ID = "dg-bar";

/**
 * Runs in <head> before the first paint. It adds its own theme-color tag ahead of
 * the one Next writes: browsers use the first, and React does not know about it.
 */
export const THEME_SCRIPT = `(function(){try{var d=document,c=(d.cookie.match(/(?:^|; )${COOKIE}=(dark|auto)/)||[])[1],k=c==="dark"||c==="auto"&&matchMedia("${DEVICE_DARK}").matches,m=d.createElement("meta");if(k)d.documentElement.setAttribute("data-theme","dark");m.name="theme-color";m.id="${BAR_ID}";m.content=k?"${BROWSER_BAR.page.dark}":"${BROWSER_BAR.page.light}";d.head.prepend(m)}catch(e){}})()`;

export function readTheme(): ThemeChoice {
  const match = /(?:^|; )dg_theme=(dark|auto)/.exec(document.cookie);
  return (match?.[1] as ThemeChoice | undefined) ?? "light";
}

export function isDark(): boolean {
  return document.documentElement.dataset.theme === "dark";
}

type BarColours = { light: string; dark: string };
let bar: BarColours = BROWSER_BAR.page;

function paintBar() {
  const meta = document.getElementById(BAR_ID) as HTMLMetaElement | null;
  if (meta) meta.content = isDark() ? bar.dark : bar.light;
}

/** Keeps the phone's status bar in other colours until the returned function is called. */
export function holdBrowserBar(colours: BarColours): () => void {
  bar = colours;
  paintBar();
  return () => {
    if (bar !== colours) return;
    bar = BROWSER_BAR.page;
    paintBar();
  };
}

/** Brings the page in line with the saved choice, if it is not already. */
export function syncTheme(smooth = false) {
  const choice = readTheme();
  const dark = choice === "dark" || (choice === "auto" && window.matchMedia(DEVICE_DARK).matches);
  const html = document.documentElement;

  const paint = () => {
    html.toggleAttribute("data-theme-switching", true);
    if (dark) html.dataset.theme = "dark";
    else delete html.dataset.theme;
    paintBar();
    window.dispatchEvent(new Event(EVENT));
    requestAnimationFrame(() => requestAnimationFrame(() => html.removeAttribute("data-theme-switching")));
  };

  if (dark === isDark()) {
    window.dispatchEvent(new Event(EVENT));
    return;
  }
  const still =
    !smooth ||
    html.classList.contains("low-data") ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    typeof document.startViewTransition !== "function";
  if (still) paint();
  else document.startViewTransition(paint);
}

export function setTheme(choice: ThemeChoice) {
  const host = window.location.hostname;
  const shared = host === ROOT_DOMAIN || host.endsWith(`.${ROOT_DOMAIN}`);
  document.cookie = [
    `${COOKIE}=${choice}`,
    "path=/",
    "max-age=31536000",
    "samesite=lax",
    ...(shared ? [`domain=.${ROOT_DOMAIN}`] : []),
    ...(window.location.protocol === "https:" ? ["secure"] : []),
  ].join("; ");
  syncTheme(true);
}

export function onThemeChange(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}

/** Follows the device, and choices made in another tab or on another address. */
export function watchTheme(): () => void {
  const sync = () => syncTheme();
  // An error page is put together in the browser, where THEME_SCRIPT does not run.
  sync();
  const onShow = () => {
    if (document.visibilityState === "visible") sync();
  };
  const device = window.matchMedia(DEVICE_DARK);
  device.addEventListener("change", sync);
  document.addEventListener("visibilitychange", onShow);
  window.addEventListener("pageshow", sync);
  return () => {
    device.removeEventListener("change", sync);
    document.removeEventListener("visibilitychange", onShow);
    window.removeEventListener("pageshow", sync);
  };
}
