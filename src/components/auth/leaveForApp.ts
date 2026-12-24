import { arrivalHash, ECHO_AFTER_MS } from "@/lib/arrival";
import { BROWSER_BAR } from "@/lib/brand-colors";
import { resolveAppDestination } from "@/lib/domains";
import { holdBrowserBar } from "@/lib/theme";

const COVER_MS = 240;
/** The next page is asked for before the cover is complete: it never answers sooner. */
const HEAD_START_MS = 110;

const APP_FILES = 'script[src*="/_next/static/"], link[href*="/_next/static/"]';

/**
 * The app has its own address, where the browser would fetch again most of what this
 * page already uses. Ask for it there while the customer is typing, so the dashboard
 * can open at once. Safe to call at every step.
 */
export function warmUpApp() {
  const app = new URL(resolveAppDestination("/dashboard"), window.location.href).origin;
  if (app === window.location.origin || document.documentElement.classList.contains("low-data")) return;
  const hint = (rel: string, href: string) => {
    if (document.head.querySelector(`link[rel="${rel}"][href="${href}"]`)) return;
    const link = document.createElement("link");
    link.rel = rel;
    link.href = href;
    document.head.append(link);
  };
  hint("preconnect", app);
  document.querySelectorAll(APP_FILES).forEach((el) => {
    const file = new URL(el.getAttribute("src") ?? el.getAttribute("href") ?? "", window.location.href);
    if (file.origin === window.location.origin) hint("prefetch", app + file.pathname + file.search);
  });
}

/**
 * Leaves sign-in for the dashboard. With the tick badge on screen, the page behind
 * it fades away and the badge stays, for the app to open (lib/arrival.ts).
 */
export function leaveForApp() {
  const url = resolveAppDestination("/dashboard");
  const badge = document.querySelector<SVGSVGElement>("svg[data-code-badge]");
  const box = badge?.getBoundingClientRect();
  const core = badge?.querySelector("circle");
  if (
    !badge ||
    !box?.width ||
    !core ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    window.location.replace(url);
    return;
  }

  const cover = document.createElement("div");
  cover.setAttribute("aria-hidden", "true");
  cover.className = "fixed inset-0 z-[90] bg-canvas";
  cover.animate([{ opacity: 0 }, { opacity: 1 }], { duration: COVER_MS, easing: "ease-out" });
  // A copy, because the page around the real one can move or be taken away.
  const copy = badge.cloneNode(true) as SVGSVGElement;
  copy.removeAttribute("class");
  copy.style.cssText = `position:fixed;overflow:visible;z-index:91;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
  const x = box.left + Number(core.getAttribute("cx"));
  const y = box.top + Number(core.getAttribute("cy"));
  const echo = document.createElement("i");
  echo.className = "badge-echo z-[90]";
  echo.style.cssText = `left:${x}px;top:${y}px;animation-delay:${ECHO_AFTER_MS}ms`;
  document.body.append(cover, echo, copy);
  // The tick is still being drawn at this point: let the copy finish it.
  const tick = copy.querySelector("path");
  tick?.animate([{ strokeDashoffset: tick.getAttribute("stroke-dashoffset") ?? 0 }, { strokeDashoffset: 0 }], {
    duration: 130,
    easing: "ease-out",
    fill: "forwards",
  });
  holdBrowserBar(BROWSER_BAR.canvas);

  const since = Date.now();
  window.setTimeout(() => window.location.replace(url + arrivalHash(x, y, since)), HEAD_START_MS);
}
