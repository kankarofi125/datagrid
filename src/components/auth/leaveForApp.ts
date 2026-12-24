import { APP_HOME, takeAppPath } from "@/lib/after-login";
import { arrivalHash, WAIT_AFTER_MS } from "@/lib/arrival";
import { resolveAppDestination } from "@/lib/domains";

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
 * Leaves sign-in for the page the customer was on the way to, or else the dashboard. With
 * the finished mark on screen, the page behind it fades away and the mark stays, for the
 * dashboard to open (lib/arrival.ts).
 */
export function leaveForApp() {
  const path = takeAppPath();
  const url = resolveAppDestination(path);
  const squares = Array.from(document.querySelectorAll<HTMLElement>("[data-done-square]"));
  const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (path !== APP_HOME || squares.length !== 4 || isStill) {
    window.location.replace(url);
    return;
  }

  const cover = document.createElement("div");
  cover.setAttribute("aria-hidden", "true");
  cover.className = "fixed inset-0 z-[90] bg-canvas";
  cover.animate([{ opacity: 0 }, { opacity: 1 }], { duration: COVER_MS, easing: "ease-out" });
  document.body.append(cover);
  // Copies, because the page around the real ones can move or be taken away.
  const [first] = squares.map((square) => {
    const box = square.getBoundingClientRect();
    const copy = square.cloneNode(true) as HTMLElement;
    copy.querySelector("input")?.remove();
    // The tick is drawn already.
    copy.querySelector(".draw-tick")?.classList.remove("draw-tick");
    copy.setAttribute("aria-hidden", "true");
    copy.style.transform = "none";
    copy.style.zIndex = "91";
    copy.style.position = "fixed";
    copy.style.left = `${box.left}px`;
    copy.style.top = `${box.top}px`;
    if (square.dataset.doneSquare !== "3") {
      copy.animate({ scale: ["1", "0.84", "1"] }, {
        duration: 1200,
        delay: WAIT_AFTER_MS + Number(square.dataset.doneSquare) * 170,
        iterations: Infinity,
        easing: "ease-in-out",
      });
    }
    document.body.append(copy);
    return box;
  });

  const since = Date.now();
  window.setTimeout(() => window.location.replace(url + arrivalHash(first!.left, first!.top, since)), HEAD_START_MS);
}
