import { APP_HOME } from "@/lib/after-login";

/**
 * From the end of sign-in to the dashboard.
 *
 * They are two addresses, so the browser loads a new page in between. Both pages show
 * the same picture at that moment: the finished mark with its tick, alone on the page
 * colour. Sign-in covers itself with it (components/auth/leaveForApp.ts) and sends along
 * where the mark stands. The app draws it there before its first paint and waits for the
 * dashboard under it. Then the lit square opens over the whole screen and lands on the
 * dashboard's own amber tile. Any other page the customer was on the way to opens the same
 * way; there the amber fades as it draws back.
 *
 * Signing in with Google ends at our server, on the way back from Google's page. There is
 * no mark on screen then, so the app's page puts one together first (arrivingAt).
 *
 * Nothing depends on it: with reduced motion, in low-data mode, on a reload or when the
 * script fails, the page simply shows.
 */

/** The mark at the end of a code check, in px. AuthCodeField gathers its boxes into it. */
export const DONE_MARK = { square: 54, gap: 9, radius: 12 } as const;

/** When the waiting mark starts to move, in ms after it was left alone. A short wait shows none of it. */
export const WAIT_AFTER_MS = 500;

type Arrival = { x: number; y: number; since: number };

/** `x`, `y`: the mark's top left corner. */
export function arrivalHash(x: number, y: number, since: number): string {
  return `#in=${x.toFixed(1)},${y.toFixed(1)},${since}`;
}

/** Null when the address does not come from a sign-in that finished just now. */
export function readArrival(hash: string, now: number): Arrival | null {
  const found = /^#in=(\d{1,4}\.\d),(\d{1,4}\.\d),(\d{13})$/.exec(hash);
  if (!found) return null;
  const since = Number(found[3]);
  if (now - since > 20_000 || since - now > 1_000) return null;
  return { x: Number(found[1]), y: Number(found[2]), since };
}

/** Says that no mark is on screen yet. No time goes with it: the server's clock is not the phone's. */
const NEW_MARK = "#in=new";

/** The page to send a customer to when sign-in ends at the server. */
export const arrivingAt = (path: string) => path + NEW_MARK;

/**
 * Sent to the browser as text, so it can only use what is inside it, its arguments
 * and the browser's own names.
 */
function open(read: typeof readArrival, mark: typeof DONE_MARK, waitAfter: number, newMark: string, home: string) {
  const isNew = location.hash === newMark;
  const step = mark.square + mark.gap;
  const side = step + mark.square;
  const arrival = isNew
    ? { x: (innerWidth - side) / 2, y: (innerHeight - side) / 2, since: Date.now() }
    : read(location.hash, Date.now());
  if (location.hash.startsWith("#in=")) {
    history.replaceState(null, "", location.pathname + location.search);
  }
  if (!arrival || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    if (localStorage.getItem("dg_low_data") === "1") return;
  } catch {
    // Storage is blocked, so low-data mode cannot be on.
  }

  /** How long the dashboard may be there without working yet, and when to stop waiting for it. */
  const SETTLE_MS = 900;
  const PATIENCE_MS = 3500;
  const GROW_MS = 430;
  const LAND_MS = 720;

  const stage = document.createElement("div");
  if (!stage.animate) return;
  const html = document.documentElement;
  stage.setAttribute("aria-hidden", "true");
  stage.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:var(--canvas)";
  const squares = [0, 1, 2].map((i) => {
    const square = document.createElement("i");
    square.style.cssText = `position:absolute;left:${arrival.x + (i % 2) * step}px;top:${arrival.y + (i >> 1) * step}px;width:${mark.square}px;height:${mark.square}px;border-radius:${mark.radius}px;background:var(--forest)`;
    square.animate({ scale: ["1", "0.84", "1"] }, {
      duration: 1200,
      // Clockwise, and in step with the page before.
      delay: waitAfter + [0, 1, 2][i]! * 170 - (Date.now() - arrival.since),
      iterations: Infinity,
      easing: "ease-in-out",
    });
    stage.append(square);
    return square;
  });

  // The lit square is a whole screen of amber seen through a square opening.
  const light = document.createElement("b");
  const opening = (x: number, y: number, w: number, h: number, r: number) =>
    `inset(${y}px ${innerWidth - x - w}px ${innerHeight - y - h}px ${x}px round ${r}px)`;
  const closed = opening(arrival.x + step, arrival.y + step, mark.square, mark.square, mark.radius);
  light.style.cssText = `position:absolute;inset:0;background:var(--brand);clip-path:${closed}`;
  const tick = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  tick.setAttribute("viewBox", "0 0 24 24");
  tick.style.cssText = `position:absolute;left:${arrival.x + step + mark.square * 0.2}px;top:${arrival.y + step + mark.square * 0.2}px;width:${mark.square * 0.6}px;height:${mark.square * 0.6}px;fill:none;stroke:var(--on-brand);stroke-width:3;stroke-linecap:round;stroke-linejoin:round`;
  const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
  line.setAttribute("d", "m5 12.5 4.5 4.5L19 7.5");
  tick.append(line);
  light.append(tick);
  stage.append(light);

  /** The mark is whole. A new one comes together first: the lit square last, then its tick. */
  let whole = !isNew;
  if (isNew) {
    const from = 30;
    light.style.transformOrigin = `${arrival.x + step + mark.square / 2}px ${arrival.y + step + mark.square / 2}px`;
    [squares[0]!, squares[1]!, light, squares[2]!].forEach((square, i) => {
      const right = i === 1 || i === 2;
      const low = i > 1;
      square.animate(
        { opacity: [0, 1, 1], scale: ["0.5", "1"], translate: [`${right ? from : -from}px ${low ? from : -from}px`, "0px 0px"] },
        { duration: 380, delay: [0, 60, 180, 120][i]!, easing: "cubic-bezier(.2,1.25,.4,1)", fill: "backwards" }
      );
    });
    line.style.strokeDasharray = "24";
    line.animate({ strokeDashoffset: [24, 0] }, { duration: 260, delay: 430, easing: "ease-out", fill: "backwards" }).onfinish =
      () => {
        whole = true;
      };
  }
  html.setAttribute("data-arriving", "");
  html.appendChild(stage);

  let over = false;
  const finish = () => {
    over = true;
    stage.remove();
    html.removeAttribute("data-arriving");
  };
  // Also in a tab in the background, where nothing is drawn.
  setTimeout(finish, PATIENCE_MS + GROW_MS + LAND_MS + 600);

  const go = () => {
    stage.style.pointerEvents = "none";
    tick.animate({ opacity: [1, 0] }, { duration: 160, fill: "forwards" });
    const grow = light.animate(
      { clipPath: [closed, "inset(0px 0px 0px 0px round 0px)"] },
      { duration: GROW_MS, easing: "cubic-bezier(.6,0,.25,1)", fill: "forwards" }
    );
    grow.onfinish = () => {
      if (over) return;
      stage.style.background = "none";
      squares.forEach((square) => square.remove());
      // Its entrances start as the amber draws back.
      html.removeAttribute("data-arriving");
      const tile = Array.from(document.querySelectorAll<HTMLElement>("#main .amber-card"))
        .map((el) => el.getBoundingClientRect())
        .find((r) => r.width > 0 && r.top < innerHeight && r.bottom > 0);
      const target = tile
        ? opening(tile.left, tile.top, tile.width, tile.height, 24)
        : opening(innerWidth / 2 - 30, innerHeight / 2 - 30, 60, 60, 14);
      light.animate(
        { clipPath: ["inset(0px 0px 0px 0px round 0px)", target] },
        { duration: LAND_MS, easing: "cubic-bezier(.3,.9,.25,1)", fill: "forwards" }
      );
      // The tile under it is the same amber: only its words appear. On a page without one it is gone on the way.
      const fade = tile ? { duration: 180, delay: LAND_MS } : { duration: 240, delay: 120 };
      light.animate({ opacity: [1, 0] }, { ...fade, fill: "forwards" }).onfinish = finish;
    };
  };

  const isHome = location.pathname === home;
  const began = performance.now();
  let last = began;
  let seen = 0;
  let calm = 0;
  const frame = (now: number) => {
    if (over) return;
    calm = now - last < 40 ? calm + 1 : 0;
    last = now;
    // The dashboard says so itself (Arrived). Any other page is there once all of it has come in.
    const dashboard = document.querySelector<HTMLElement>("#main [data-arrived]");
    const isThere = isHome ? dashboard !== null : document.readyState !== "loading";
    const works = isHome ? dashboard?.dataset.arrived === "ready" : document.readyState === "complete";
    if (isThere && !seen) seen = now;
    const ready = works && document.fonts.status === "loaded" && calm > 2;
    if (whole && (ready || (seen && now - seen > SETTLE_MS) || now - began > PATIENCE_MS)) return go();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export const ARRIVAL_SCRIPT = `try{(${open})(${readArrival},${JSON.stringify(DONE_MARK)},${WAIT_AFTER_MS},${JSON.stringify(NEW_MARK)},${JSON.stringify(APP_HOME)})}catch(e){}`;
