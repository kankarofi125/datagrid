/**
 * From the tick at the end of sign-in to the dashboard.
 *
 * They are two addresses, so the browser loads a new page in between. Both pages
 * show the same picture at that moment: the tick badge, alone on the page colour.
 * Sign-in covers itself with it (components/auth/leaveForApp.ts) and sends along
 * where the badge stands. The app draws it there before its first paint, waits for
 * the dashboard under it, and opens the badge with the dashboard inside.
 *
 * Nothing depends on it: with reduced motion, in low-data mode, on a reload or when
 * the script fails, the page simply shows.
 */

/** The finished badge, around its own centre. AuthCodeField draws it with the same numbers. */
export const BADGE = {
  /** Six round lobes, this far out and this big, around a round core. */
  reach: 26,
  lobe: 21,
  core: 41.5,
  tick: "M-15 1 L-4.5 11.5 L16 -10",
  tickLength: 44.6,
  tickWidth: 6,
  /** Coral to navy, top to bottom. The plum stop keeps the blend from turning brown. */
  stops: [
    [0, "--brand-bright"],
    [0.34, "--brand"],
    [0.7, "#641843"],
    [1, "--navy"],
  ],
} as const;

/** When the first echo leaves the badge, in ms after it was left alone. A short wait shows none. */
export const ECHO_AFTER_MS = 550;

type Arrival = { x: number; y: number; since: number };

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

/**
 * Sent to the browser as text, so it can only use what is inside it, its arguments
 * and the browser's own names.
 */
function openBadge(read: typeof readArrival, badge: typeof BADGE, echoAfter: number) {
  const arrival = read(location.hash, Date.now());
  if (location.hash.startsWith("#in=")) {
    history.replaceState(null, "", location.pathname + location.search);
  }
  if (!arrival || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    if (localStorage.getItem("dg_low_data") === "1") return;
  } catch {
    // Storage is blocked, so low-data mode cannot be on.
  }
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d");
  if (!pen) return;

  const OPEN_MS = 1250;
  /** The share of it in which the badge draws breath before it grows. */
  const BREATH = 0.14;
  /** How long the dashboard may be there without working yet, and when to stop waiting for it. */
  const SETTLE_MS = 900;
  const PATIENCE_MS = 3500;

  const html = document.documentElement;
  const css = getComputedStyle(html);
  const colour = (name: string) => (name[0] === "#" ? name : css.getPropertyValue(name).trim());
  const page = colour("--canvas");
  const shadow = colour("--scrim-rgb");
  const { x, y } = arrival;
  let width = 0;
  let height = 0;

  const smooth = (v: number) => {
    const t = Math.max(0, Math.min(1, v));
    return t * t * (3 - 2 * t);
  };

  const fit = (sharpness: number) => {
    const ratio = Math.min(sharpness, devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  /** The badge's outline; `even` turns its lobes into a wave, without corners when it is large. */
  const trace = (size: number, turn: number, even: number) => {
    const sixth = Math.PI / 3;
    pen.beginPath();
    for (let i = 0; i < 180; i++) {
      const angle = (i * Math.PI) / 90;
      const off = (angle % sixth) - sixth / 2;
      const lobe =
        badge.reach * Math.cos(off) +
        Math.sqrt(badge.lobe ** 2 - (badge.reach * Math.sin(off)) ** 2);
      const exact = Math.max(badge.core, lobe);
      const wave = 44.3 + 2.7 * Math.cos(6 * off);
      const radius = size * (exact + (wave - exact) * even);
      pen.lineTo(x + radius * Math.sin(angle + turn), y - radius * Math.cos(angle + turn));
    }
    pen.closePath();
  };

  /** `around`: how much of the page colour covers the rest. `gone`: how much of the tick has run off. */
  const paint = (around: number, size: number, turn: number, even: number, gone: number, hole: number, shade: number) => {
    pen.globalCompositeOperation = "source-over";
    pen.clearRect(0, 0, width, height);
    pen.globalAlpha = around;
    pen.fillStyle = page;
    pen.fillRect(0, 0, width, height);
    pen.globalAlpha = 1;
    const half = size * (badge.reach + badge.lobe);
    const blend = pen.createLinearGradient(0, y - half, 0, y + half);
    badge.stops.forEach(([at, name]) => blend.addColorStop(at, colour(name)));
    trace(size, turn, even);
    pen.fillStyle = blend;
    pen.fill();
    if (gone < 1) {
      pen.save();
      pen.translate(x, y);
      pen.scale(size, size);
      pen.strokeStyle = "white";
      pen.lineWidth = badge.tickWidth;
      pen.lineCap = pen.lineJoin = "round";
      if (gone > 0) {
        pen.setLineDash([badge.tickLength, badge.tickLength]);
        pen.lineDashOffset = -gone * badge.tickLength;
      }
      pen.stroke(new Path2D(badge.tick));
      pen.restore();
    }
    if (hole > 0) {
      pen.globalCompositeOperation = "destination-out";
      trace(size * hole, turn, even);
      pen.fill();
      // The rim throws a shadow on the page behind it.
      const edge = size * hole * 47;
      const depth = pen.createRadialGradient(x, y, edge * 0.7, x, y, edge);
      depth.addColorStop(0, `rgb(${shadow} / 0)`);
      depth.addColorStop(1, `rgb(${shadow} / ${0.3 * shade})`);
      pen.globalCompositeOperation = "destination-over";
      pen.fillStyle = depth;
      trace(size * hole, turn, even);
      pen.fill();
    }
  };

  const draw = (p: number) => {
    const gone = smooth((p - 0.07) / 0.15);
    if (p < BREATH) {
      const breath = p / BREATH;
      return paint(breath, 1 - 0.09 * Math.sin((breath * Math.PI) / 2), 0, 0, gone, 0, 0);
    }
    const u = (p - BREATH) / (1 - BREATH);
    // From standstill, and off the screen without slowing down.
    const go = u * u * (2.1 - 1.1 * u);
    const far = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    const last = far / (41.6 * 0.9);
    paint(
      1,
      0.91 * (last / 0.91) ** go,
      go * (Math.PI / 2),
      smooth(u / 0.45),
      gone,
      0.9 * smooth((u - 0.09) / 0.62),
      1 - smooth((u - 0.4) / 0.6)
    );
  };

  const stage = document.createElement("div");
  let over = false;
  const finish = () => {
    over = true;
    removeEventListener("resize", resize);
    stage.remove();
    html.removeAttribute("data-arriving");
  };
  let clock = -1;
  const resize = () => {
    fit(clock < 0 ? 3 : 2);
    draw(Math.max(0, clock));
  };

  html.setAttribute("data-arriving", "");
  stage.setAttribute("aria-hidden", "true");
  stage.style.cssText = `position:fixed;inset:0;z-index:2147483647;background:${page}`;
  // In step with the echo on the page before.
  const echo = document.createElement("i");
  echo.className = "badge-echo";
  echo.style.cssText = `left:${x}px;top:${y}px;animation-delay:${echoAfter - (Date.now() - arrival.since)}ms`;
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  stage.append(echo, canvas);
  html.appendChild(stage);
  resize();
  addEventListener("resize", resize);
  // Also in a tab in the background, where nothing is drawn.
  setTimeout(finish, PATIENCE_MS + 3 * OPEN_MS);

  const began = performance.now();
  let last = began;
  let seen = 0;
  let calm = 0;
  const frame = (now: number) => {
    if (over) return;
    const passed = now - last;
    last = now;
    if (clock < 0) {
      const here = document.querySelector<HTMLElement>("#main [data-arrived]");
      if (here && !seen) seen = now;
      calm = passed < 40 ? calm + 1 : 0;
      const ready = here?.dataset.arrived === "ready" && document.fonts.status === "loaded" && calm > 2;
      if (ready || (seen && now - seen > SETTLE_MS) || now - began > PATIENCE_MS) {
        clock = 0;
        stage.style.pointerEvents = "none";
        fit(2);
        // The whole app comes closer, around the badge. Piece by piece, because a
        // transform around the fixed tab bar would take it off the bottom of the screen.
        document.querySelectorAll<HTMLElement>(".customer-app > *").forEach((piece) => {
          const box = piece.getBoundingClientRect();
          if (!box.width) return;
          const from = 0.84;
          const dx = (1 - from) * (x - box.left - box.width / 2);
          const dy = (1 - from) * (y - box.top - box.height / 2);
          piece.animate(
            [{ transform: `translate(${dx}px, ${dy}px) scale(${from})` }, { transform: "none" }],
            { duration: OPEN_MS * (1 - BREATH), delay: OPEN_MS * BREATH, easing: "cubic-bezier(.3,.1,.2,1)", fill: "backwards" }
          );
        });
      }
    } else {
      // A slow frame makes it longer, not jumpy.
      clock += Math.min(passed, 40) / OPEN_MS;
      if (clock >= 1) return finish();
      if (clock >= BREATH && echo.isConnected) {
        // From here the canvas covers everything itself.
        echo.remove();
        stage.style.background = "none";
      }
    }
    if (clock >= 0) draw(clock);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export const ARRIVAL_SCRIPT = `try{(${openBadge})(${readArrival},${JSON.stringify(BADGE)},${ECHO_AFTER_MS})}catch(e){}`;
