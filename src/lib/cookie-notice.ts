import { classifyHost, getUserCookieDomain } from "@/lib/domains";

/** The one-time notice about cookies: whether it has been read, and where it never shows. */
const COOKIE = "dg_cookies";
const EVENT = "dg-cookie-notice";
/** As long as the card takes to leave, so nothing else takes its place before then. */
const LEAVE_MS = 300;

export function readNoticeCookie(cookies: string): boolean {
  return new RegExp(`(?:^|; )${COOKIE}=1(?:;|$)`).test(cookies);
}

/** One cookie for every DataGrid address, like the theme. */
export function noticeCookie(host: string, protocol: string): string {
  const domain = getUserCookieDomain(host);
  return [
    `${COOKIE}=1`,
    "path=/",
    "max-age=31536000",
    "samesite=lax",
    ...(domain ? [`domain=${domain}`] : []),
    ...(protocol === "https:" ? ["secure"] : []),
  ].join("; ");
}

/** Admin pages are for staff and never show it. */
export function neverShows(host: string, path: string): boolean {
  return classifyHost(host) === "admin" || /^(\/auth)?\/admin(\/|$)/.test(path);
}

/* Browser only from here on. */

/** Remembered here too, so a blocked cookie does not bring the card back on the next page. */
let answered = false;
let leaving = false;

const announce = () => window.dispatchEvent(new Event(EVENT));

export function isNoticeAnswered(): boolean {
  return answered || readNoticeCookie(document.cookie);
}

/**
 * True when there is no card on this page, so other pop-ups may show. Never in the app:
 * customers met it before they signed in, and there it would lie over what they pay for.
 */
export function isNoticeClear(): boolean {
  if (leaving) return false;
  return (
    isNoticeAnswered() ||
    neverShows(window.location.host, window.location.pathname) ||
    Boolean(document.querySelector(".customer-app"))
  );
}

export function answerNotice() {
  answered = true;
  leaving = true;
  document.cookie = noticeCookie(window.location.hostname, window.location.protocol);
  announce();
  window.setTimeout(() => {
    leaving = false;
    announce();
  }, LEAVE_MS);
}

/** Also looks again when the tab is returned to, in case it was answered in another. */
export function onNoticeChange(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  window.addEventListener("pageshow", callback);
  document.addEventListener("visibilitychange", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("pageshow", callback);
    document.removeEventListener("visibilitychange", callback);
  };
}
