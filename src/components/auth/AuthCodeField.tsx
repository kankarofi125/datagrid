"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
} from "react";
import { animate, frame, useMotionValue } from "framer-motion";
import { cn } from "@/lib/cn";
import { useDigitBoxes } from "@/components/ui/useDigitBoxes";
import { BADGE } from "@/lib/arrival";
import { closeTouchKeyboard, hasTouchKeyboard } from "@/lib/touch-keyboard";

export type CodePhase = "idle" | "checking" | "wrong" | "done";

/** Curl-in: last digit settles (0.15 s), then the row closes into the ring (0.75 s). */
export const CODE_CHECK_MIN_MS = 900;
/** Petals merge into the badge (0.45 s), then the tick finishes drawing (0.85 s). */
export const CODE_DONE_MS = 900;

const TAU = Math.PI * 2;
/** Six lobes on the badge, so the spin always stops on a multiple of this. */
const LOBE = TAU / 6;
const SPIN_SECONDS = 1.8;
const SPIN_SPEED = TAU / SPIN_SECONDS;
const ROLL_MS = 250;
const BOX_RADIUS = 14;

const RING_R = 46;
const BADGE_R = BADGE.reach;
const LOBE_SIZE = BADGE.lobe * 2;
const CORE_R = BADGE.core;

const STATUS: Record<CodePhase, string> = {
  idle: "",
  checking: "Checking",
  wrong: "Incorrect",
  done: "Confirmed",
};

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** When a PIN step last ended with the cursor still in its boxes. */
let leftPinTypingAt = -Infinity;

type Geometry = {
  height: number;
  centerX: number;
  pitch: number;
  boxW: number;
  boxH: number;
  cells: number[];
};

type Props = {
  length: number;
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  phase: CodePhase;
  /** The boxes are back and the digits have rolled out: clear the value and set phase "idle". */
  onWrongEnd?: () => void;
  masked?: boolean;
  /** Computers only: on a phone the keyboard waits for a tap on the boxes. */
  autoFocus?: boolean;
  disabled?: boolean;
  "aria-label": string;
};

/**
 * Sends the code boxes in `content` out of the envelope one by one, each along
 * an arc to its place. Moves only their wrappers, so typing works throughout.
 */
export function dealCodeBoxes(content: HTMLElement, envelope: DOMRect, delay = 0) {
  // Already being checked (the whole PIN was typed mid-fold): leave the boxes to the curl.
  if (content.querySelector('[data-code-cell] [aria-disabled="true"]')) return;
  const cells = Array.from(content.querySelectorAll<HTMLElement>("[data-code-cell]"));
  const FLIGHT = 560;
  const GAP = 55;
  const fromX = envelope.left + envelope.width / 2;
  const fromY = envelope.top + envelope.height * 0.55;
  cells.forEach((cell, i) => {
    const box = cell.getBoundingClientRect();
    const dx = fromX - (box.left + box.width / 2);
    const dy = fromY - (box.top + box.height / 2);
    const side = i - (cells.length - 1) / 2;
    // Quadratic curve: up and out of the envelope, then down into the row.
    const bendX = dx * 0.25;
    const bendY = dy - 26;
    const STEPS = 12;
    const frames = Array.from({ length: STEPS + 1 }, (_, k) => {
      const t = k / STEPS;
      const u = 1 - t;
      const x = u * u * dx + 2 * u * t * bendX;
      const y = u * u * dy + 2 * u * t * bendY;
      const grow = 0.2 + 0.8 * smooth(t / 0.8);
      return {
        offset: t,
        opacity: clamp(t / 0.12),
        transform: `translate(${x}px, ${y}px) rotate(${side * 9 * u}deg) scale(${grow})`,
      };
    });
    cell.animate(frames, {
      duration: FLIGHT,
      delay: delay + i * GAP,
      easing: "cubic-bezier(.3,.1,.2,1)",
      fill: "backwards",
    });
  });
  content.querySelector<HTMLElement>("[data-code-ring]")?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, {}], {
    duration: FLIGHT + 60,
    delay,
    fill: "backwards",
  });
  content.querySelector<HTMLElement>("[data-code-hint]")?.animate([{ opacity: 0 }, {}], {
    duration: 240,
    delay: delay + FLIGHT + cells.length * GAP,
    fill: "backwards",
  });
}

/**
 * One-box-per-digit code or PIN field. While checking, the row curls into a
 * spinning ring; it unrolls when wrong and merges into a tick badge when done.
 */
export function AuthCodeField({
  length,
  value,
  onChange,
  onComplete,
  phase,
  onWrongEnd,
  masked = false,
  autoFocus,
  disabled,
  "aria-label": ariaLabel,
}: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const gradientId = `code-grad-${uid}`;
  const maskId = `code-mask-${uid}`;
  const digits = value.replace(/\D/g, "").slice(0, length);
  // The inputs stay enabled during a check, so on a computer the cursor stays where it is.
  const busy = phase !== "idle";
  const locked = disabled || busy;
  const { refs, boxProps, focusBox } = useDigitBoxes({
    digits,
    length,
    autoFocus: autoFocus && !hasTouchKeyboard(),
    disabled,
    locked: busy,
    preventScroll: true,
    onChange,
    onComplete,
    instantFocus: true,
  });
  // Six lobes: the typed cells, plus two that grow in for a 4-digit PIN.
  const extra = Math.max(0, 6 - length);

  const rootRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gradientRef = useRef<SVGLinearGradientElement>(null);
  const coreRef = useRef<SVGCircleElement>(null);
  const tickRef = useRef<SVGPathElement>(null);
  const petalRefs = useRef<Array<SVGRectElement | null>>([]);
  const outlineRefs = useRef<Array<SVGRectElement | null>>([]);
  const cellRefs = useRef<Array<HTMLDivElement | null>>([]);
  const faceRefs = useRef<Array<HTMLDivElement | null>>([]);
  const boxRefs = useRef<Array<HTMLDivElement | null>>([]);
  const reelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const ringRef = useRef<HTMLDivElement>(null);

  const geometry = useRef<Geometry | null>(null);
  const paintRef = useRef<() => void>(() => {});
  const shown = useRef<string[]>([]);
  const reelRuns = useRef<Array<{ stop: () => void } | null>>([]);
  const rolledAt = useRef(0);
  /** Set once the wrong code has rolled away, so the old value does not flash back. */
  const holdBlank = useRef(false);
  const mounted = useRef(false);
  const phaseRef = useRef(phase);
  const prevPhase = useRef<CodePhase>("idle");
  const digitsRef = useRef(digits);
  const wrongEndRef = useRef(onWrongEnd);
  const focusedRef = useRef<number | null>(null);

  const curl = useMotionValue(0);
  const fill = useMotionValue(0);
  const merge = useMotionValue(0);
  const spin = useMotionValue(0);
  const tick = useMotionValue(0);
  const shake = useMotionValue(0);
  const ringX = useMotionValue(0);

  const [focused, setFocused] = useState<number | null>(null);

  useLayoutEffect(() => {
    phaseRef.current = phase;
    digitsRef.current = digits;
    wrongEndRef.current = onWrongEnd;
  });

  /* ---------- phone keyboard ---------- */

  // Nothing to type for now: put the keyboard away, so the ring has the whole screen.
  const noTyping = disabled || phase === "checking";
  useEffect(() => {
    if (noTyping) void closeTouchKeyboard();
  }, [noTyping]);

  // From one PIN step to the next the customer is still typing: leave the keyboard up.
  useLayoutEffect(() => {
    if (!masked) return;
    const boxes = refs.current;
    if (hasTouchKeyboard() && performance.now() - leftPinTypingAt < 100) focusBox(0);
    return () => {
      if (boxes.includes(document.activeElement as HTMLInputElement)) {
        leftPinTypingAt = performance.now();
      }
    };
    // Only when the step appears and when it goes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- digits ---------- */

  function showDigit(i: number, char: string, motion: boolean) {
    const reel = reelRefs.current[i];
    if (!reel) return;
    const prev = shown.current[i] || "";
    shown.current[i] = char;
    reelRuns.current[i]?.stop();
    reelRuns.current[i] = null;

    const item = (content: string, faded = false) => {
      const el = document.createElement("span");
      el.className = "flex h-full w-full shrink-0 items-center justify-center";
      if (faded) el.style.opacity = "0.35";
      if (masked && content) {
        const dot = document.createElement("span");
        dot.className = "size-3 rounded-full bg-ink";
        el.appendChild(dot);
      } else {
        el.textContent = content;
      }
      return el;
    };
    const rest = () => {
      reel.style.transform = "";
      reel.replaceChildren(item(shown.current[i] || ""));
    };

    if (!motion || reducedMotion()) return rest();
    rolledAt.current = performance.now();

    if (masked) {
      const el = item(char || prev);
      reel.style.transform = "";
      reel.replaceChildren(el);
      const dot = el.firstElementChild as HTMLElement | null;
      if (!dot) return rest();
      reelRuns.current[i] = animate(0, 1, {
        duration: char ? 0.24 : 0.16,
        ease: "easeOut",
        onUpdate: (p) => {
          // Pop in with a small overshoot; shrink away on delete.
          const s = char ? p + Math.sin(p * Math.PI) * 0.35 : 1 - p;
          dot.style.transform = `scale(${s})`;
        },
        onComplete: rest,
      });
      return;
    }

    let steps: number;
    let direction: number;
    if (char) {
      const d = Number(char);
      reel.replaceChildren(
        item(prev, true),
        item(String((d + 8) % 10), true),
        item(String((d + 9) % 10), true),
        item(char),
      );
      steps = 3;
      direction = -1;
    } else {
      // Delete: the digit drops out of the bottom of the box.
      reel.replaceChildren(item(prev));
      steps = 1;
      direction = 1;
    }
    reel.style.transform = "translateY(0%)";
    reelRuns.current[i] = animate(0, 1, {
      duration: (char ? ROLL_MS : 160) / 1000,
      ease: char ? [0.2, 0.7, 0.2, 1] : "easeIn",
      onUpdate: (p) => {
        reel.style.transform = `translateY(${direction * steps * p * 100}%)`;
      },
      onComplete: rest,
    });
  }

  function syncDigits(motion: boolean) {
    for (let i = 0; i < length; i++) {
      const char = holdBlank.current ? "" : digitsRef.current[i] || "";
      if ((shown.current[i] || "") !== char) showDigit(i, char, motion);
    }
  }

  useLayoutEffect(() => {
    digitsRef.current = digits;
    syncDigits(mounted.current);
    mounted.current = true;
    // syncDigits reads refs only; it must run when the value changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digits, length]);

  useLayoutEffect(() => {
    for (let i = 0; i < length; i++) showDigit(i, shown.current[i] || "", false);
    // Redraw when dots and numbers swap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [masked]);

  /* ---------- focus ring ---------- */

  function placeRing(i: number, glide: boolean) {
    const cell = cellRefs.current[i];
    const ring = ringRef.current;
    if (!cell || !ring) return;
    ring.style.width = `${cell.offsetWidth}px`;
    ring.style.height = `${cell.offsetHeight}px`;
    if (glide) animate(ringX, cell.offsetLeft, { type: "spring", stiffness: 520, damping: 40 });
    else {
      ringX.jump(cell.offsetLeft);
      ring.style.transform = `translateX(${cell.offsetLeft}px)`;
    }
  }

  useEffect(() => ringX.on("change", (x) => {
    if (ringRef.current) ringRef.current.style.transform = `translateX(${x}px)`;
  }), [ringX]);

  /* ---------- painting ---------- */

  useLayoutEffect(() => {
    const measure = () => {
      const root = rootRef.current;
      const row = rowRef.current;
      const first = cellRefs.current[0];
      if (!root || !row || !first) return;
      const cells: number[] = [];
      for (let i = 0; i < length; i++) {
        const cell = cellRefs.current[i];
        if (cell) cells.push(row.offsetLeft + cell.offsetLeft + cell.offsetWidth / 2);
      }
      geometry.current = {
        height: root.offsetHeight,
        centerX: (cells[0] + cells[cells.length - 1]) / 2,
        pitch: cells.length > 1 ? cells[1] - cells[0] : first.offsetWidth,
        boxW: first.offsetWidth,
        boxH: first.offsetHeight,
        cells,
      };
    };

    const paint = () => {
      const g = geometry.current;
      const svg = svgRef.current;
      const row = rowRef.current;
      if (!g || !svg || !row) return;
      const c = curl.get();
      const f = fill.get();
      const m = merge.get();
      const resting = c < 0.001 && f < 0.001 && m < 0.001;
      const x = shake.get();
      row.style.transform = `translate(${x}px, -50%)`;
      svg.style.display = resting ? "none" : "";

      const n = length;
      const k = smooth(c);
      const petalW = n > 4 ? 30 : 34;
      const petalH = n > 4 ? 44 : 46;
      const radius = lerp(RING_R, BADGE_R, m);
      const centerY = g.height / 2;
      // Spin only once the row is nearly closed, or the wide arc would slide sideways.
      const turn = Math.atan2(Math.sin(spin.get()), Math.cos(spin.get())) * smooth((c - 0.7) / 0.3);
      const step = (c * TAU) / n;
      const pitch = lerp(g.pitch, (TAU * radius) / n, c);

      const place = (angle: number) => ({
        x: g.centerX + Math.sin(angle) * radius,
        y: centerY - Math.cos(angle) * radius,
      });
      const shape = (el: SVGRectElement | null, px: number, py: number, w: number, h: number, angle: number, round: number) => {
        if (!el) return;
        el.setAttribute("x", `${px - w / 2}`);
        el.setAttribute("y", `${py - h / 2}`);
        el.setAttribute("width", `${w}`);
        el.setAttribute("height", `${h}`);
        el.setAttribute("rx", `${lerp(Math.min(BOX_RADIUS, w / 2), w / 2, round)}`);
        el.setAttribute("ry", `${lerp(Math.min(BOX_RADIUS, h / 2), h / 2, round)}`);
        el.setAttribute("transform", `rotate(${(angle * 180) / Math.PI} ${px} ${py})`);
      };

      for (let i = 0; i < n; i++) {
        const s = i - (n - 1) / 2;
        let angle = s * step;
        let px: number;
        let py: number;
        if (step < 0.001) {
          px = g.centerX + s * pitch;
          py = centerY;
        } else {
          // As the arc closes, its radius and centre settle early on the ring's own,
          // so no petal swings below the field while it spins or unrolls.
          const r = lerp(pitch / step, radius, smooth((c - 0.4) / 0.52));
          const lift = lerp(c * radius, r, smooth((c - 0.35) / 0.55));
          px = g.centerX + r * Math.sin(angle + turn);
          py = centerY + r * (1 - Math.cos(angle + turn)) - lift;
        }
        angle += turn;
        if (n === 4 && m > 0) {
          // Four petals open out to four of the six lobe positions.
          const target = [-150, -30, 30, 150][i] * (Math.PI / 180) + turn;
          angle = lerp(angle, target, m);
          const at = place(angle);
          px = lerp(px, at.x, m);
          py = lerp(py, at.y, m);
        }
        const w = lerp(lerp(g.boxW, petalW, k), LOBE_SIZE, m);
        const h = lerp(lerp(g.boxH, petalH, k), LOBE_SIZE, m);
        const round = Math.max(k * k, m);
        const petal = petalRefs.current[i];
        const outline = outlineRefs.current[i];
        shape(petal, px, py, w, h, angle, round);
        shape(outline, px, py, w - 1, h - 1, angle, round);
        // Colour washes in from the left, one box just behind the next.
        const tint = smooth(f * 1.5 - (i / (n - 1)) * 0.5);
        petal?.setAttribute("fill-opacity", `${tint}`);
        outline?.setAttribute("opacity", `${1 - smooth(tint * 1.4)}`);

        const face = faceRefs.current[i];
        const box = boxRefs.current[i];
        if (box) box.style.opacity = resting ? "" : "0";
        if (face) {
          face.style.transform = resting
            ? ""
            : `translate(${px - g.cells[i]}px, ${py - centerY}px) rotate(${(angle * 180) / Math.PI}deg)`;
          face.style.opacity = resting ? "" : `${1 - clamp((tint - 0.45) / 0.5)}`;
        }
      }

      for (let j = 0; j < extra; j++) {
        const angle = (j === 0 ? -Math.PI / 2 : Math.PI / 2) + turn;
        // They grow out of the middle, so no loose dots show on the way.
        const reach = radius * smooth(m);
        const size = LOBE_SIZE * smooth((m - 0.3) / 0.7);
        const x = g.centerX + Math.sin(angle) * reach;
        const y = centerY - Math.cos(angle) * reach;
        shape(petalRefs.current[n + j], x, y, size, size, angle, 1);
      }

      coreRef.current?.setAttribute("cx", `${g.centerX}`);
      coreRef.current?.setAttribute("cy", `${centerY}`);
      coreRef.current?.setAttribute("r", `${CORE_R * smooth((m - 0.1) / 0.5)}`);

      // The gradient belongs to the space: left to right in the row, top to bottom in the ring.
      const half = lerp((g.pitch * (n - 1) + g.boxW) / 2, radius + lerp(petalH, LOBE_SIZE, m) / 2, k);
      const axis = (k * Math.PI) / 2;
      const gradient = gradientRef.current;
      gradient?.setAttribute("x1", `${g.centerX - Math.cos(axis) * half}`);
      gradient?.setAttribute("y1", `${centerY - Math.sin(axis) * half}`);
      gradient?.setAttribute("x2", `${g.centerX + Math.cos(axis) * half}`);
      gradient?.setAttribute("y2", `${centerY + Math.sin(axis) * half}`);

      const t = tick.get();
      const path = tickRef.current;
      path?.setAttribute("transform", `translate(${g.centerX} ${centerY})`);
      path?.setAttribute("stroke-dashoffset", `${1 - t}`);
      path?.setAttribute("opacity", t > 0.02 ? "1" : "0");
    };

    paintRef.current = paint;
    measure();
    paint();

    const schedule = () => frame.render(paint);
    const unsubscribe = [curl, fill, merge, spin, tick, shake].map((v) => v.on("change", schedule));
    const observer = new ResizeObserver(() => {
      measure();
      paint();
      // The row is centred, so the boxes move when the width changes.
      if (focusedRef.current !== null) placeRing(focusedRef.current, false);
    });
    if (rootRef.current) observer.observe(rootRef.current);
    const runs = reelRuns.current;
    return () => {
      unsubscribe.forEach((off) => off());
      observer.disconnect();
      runs.forEach((run) => run?.stop());
    };
    // placeRing reads refs and a motion value only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [length, extra, curl, fill, merge, spin, tick, shake]);

  /* ---------- phases ---------- */

  useEffect(() => {
    // A code pasted while the boxes are still flying in: land them first.
    if (phase !== "idle") cellRefs.current.forEach((cell) => cell?.getAnimations().forEach((a) => a.finish()));
    const from = prevPhase.current;
    let alive = true;
    const running: Array<{ stop: () => void }> = [];
    const timers: number[] = [];
    const run = <T extends { stop: () => void }>(controls: T) => {
      running.push(controls);
      return controls;
    };
    const later = (ms: number, fn: () => void) => {
      timers.push(window.setTimeout(() => alive && fn(), ms));
    };
    const still = reducedMotion();
    const set = (c: number, f: number, m: number, t: number) => {
      curl.set(c);
      fill.set(f);
      merge.set(m);
      tick.set(t);
      spin.set(0);
      shake.set(0);
      paintRef.current();
    };

    if (phase !== "wrong") holdBlank.current = false;
    if (phase !== "idle") syncDigits((!holdBlank.current && performance.now() - rolledAt.current < ROLL_MS));

    /** Back to the row from wherever the shape is now. Returns the time it takes, in ms. */
    const unroll = (pace = 1) => {
      const c = curl.get();
      if (c < 0.001 && fill.get() < 0.001 && merge.get() < 0.001) return 0;
      const time = (0.3 + 0.3 * c) * pace;
      run(animate(tick, 0, { duration: 0.1 }));
      run(animate(merge, 0, { duration: 0.25, ease: "easeInOut" }));
      run(animate(spin, Math.round(spin.get() / TAU) * TAU, { duration: 0.34 * pace, ease: "easeInOut" }));
      run(animate(curl, 0, { duration: time, ease: [0.6, 0, 0.25, 1] }));
      run(animate(fill, 0, { delay: time * 0.55, duration: time * 0.45 }));
      return time * 1000;
    };

    if (phase === "checking") {
      if (still) set(1, 1, 0, 0);
      else {
        // Let the last digit finish rolling before the row moves.
        const wait = curl.get() > 0.01 ? 0 : 0.15;
        run(animate(shake, 0, { duration: 0.1 }));
        run(animate(tick, 0, { duration: 0.1 }));
        run(animate(merge, 0, { duration: 0.3 }));
        run(animate(fill, 1, { delay: wait, duration: 0.36, ease: "easeOut" }));
        run(animate(curl, 1, { delay: wait + 0.08, duration: 0.67, ease: [0.5, 0, 0.2, 1] }));
        // Ease into the steady turn as the ring closes.
        later((wait + 0.45) * 1000, () => {
          const start = spin.get();
          const ramp = 0.4;
          const end = start + (SPIN_SPEED * ramp) / 2;
          const easing = run(animate(spin, end, { duration: ramp, ease: (t: number) => t * t }));
          later(ramp * 1000, () => {
            easing.stop();
            run(animate(spin, [end, end + TAU], { duration: SPIN_SECONDS, ease: "linear", repeat: Infinity }));
          });
        });
      }
    } else if (phase === "done") {
      if (still) set(1, 1, 1, 1);
      else {
        const c = curl.get();
        const catchUp = c > 0.95 ? 0 : 0.35;
        run(animate(shake, 0, { duration: 0.1 }));
        run(animate(fill, 1, { duration: 0.25 }));
        run(animate(curl, 1, { duration: catchUp || 0.15, ease: "easeInOut" }));
        run(animate(merge, 1, { delay: catchUp, duration: 0.46, ease: [0.45, 0, 0.2, 1] }));
        // Coast to the next six-lobe stop, starting at about the current speed.
        const start = spin.get();
        if (Math.abs(start) > 0.001) {
          // While the ring is still open, take the nearest stop so no petal jumps.
          const end = c > 0.95 ? Math.ceil((start + 0.5) / LOBE) * LOBE : Math.round(start / LOBE) * LOBE;
          const duration = c > 0.95 ? Math.min(0.8, (2 * (end - start)) / SPIN_SPEED) : 0.3;
          run(animate(spin, end, { duration, ease: (t: number) => t * (2 - t) }));
        }
        run(animate(tick, 1, { delay: catchUp + 0.5, duration: 0.35, ease: "easeOut" }));
      }
    } else if (phase === "wrong") {
      const finish = () => {
        holdBlank.current = true;
        wrongEndRef.current?.();
      };
      if (still) {
        set(0, 0, 0, 0);
        later(0, () => {
          holdBlank.current = true;
          syncDigits(false);
          finish();
        });
      } else {
        // Straight from "idle" there is nothing to uncurl: just let the last digit land.
        const settling = Math.max(0, ROLL_MS - (performance.now() - rolledAt.current));
        later(Math.max(unroll(), settling), () => {
          run(animate(shake, [0, -8, 7, -5, 3, 0], { duration: 0.38, ease: "easeInOut" }));
          later(520, () => {
            holdBlank.current = true;
            const filled = shown.current.slice(0, length);
            let order = 0;
            for (let i = length - 1; i >= 0; i--) {
              if (filled[i]) later(order++ * 55, () => showDigit(i, "", true));
            }
            later(order * 55 + 180, finish);
          });
        });
      }
    } else {
      syncDigits(false);
      if (still) set(0, 0, 0, 0);
      else {
        run(animate(shake, 0, { duration: 0.1 }));
        unroll(0.7);
      }
      // After a wrong code, start again at the first empty box (on a phone, at the next tap).
      if (from === "wrong" && !disabled && !hasTouchKeyboard()) focusBox(digitsRef.current.length);
    }
    prevPhase.current = phase;

    return () => {
      alive = false;
      timers.forEach((t) => window.clearTimeout(t));
      running.forEach((r) => r.stop());
    };
    // Runs on phase changes only; everything else it reads is a ref or a motion value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  /* ---------- focus ring ---------- */

  useEffect(() => ringX.on("change", (x) => {
    if (ringRef.current) ringRef.current.style.transform = `translateX(${x}px)`;
  }), [ringX]);

  function handleFocus(i: number, e: FocusEvent<HTMLInputElement>) {
    boxProps(i).onFocus(e);
    setFocused(i);
    focusedRef.current = i;
    placeRing(i, refs.current.includes(e.relatedTarget as HTMLInputElement) && !reducedMotion());
  }

  /** A tap anywhere on the row starts at the first empty box. A filled one can be tapped to change it. */
  function handlePress(e: MouseEvent<HTMLDivElement>) {
    const box = refs.current.indexOf(e.target as HTMLInputElement);
    if (!busy && (disabled || (box >= 0 && box <= digits.length))) return;
    e.preventDefault();
    // During a check the row is a ring: a tap must not bring the keyboard back.
    if (!busy) focusBox(digits.length);
  }

  const sizeClass =
    length > 4 ? "h-14 w-11 sm:h-16 sm:w-[52px]" : "h-16 w-14 sm:h-[4.5rem] sm:w-16";

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={ariaLabel}
      className="relative h-36 w-full sm:h-[9.5rem]"
      onMouseDown={handlePress}
    >
      <svg
        ref={svgRef}
        data-code-badge
        aria-hidden="true"
        focusable="false"
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
        style={{ display: "none" }}
      >
        <defs>
          <linearGradient ref={gradientRef} id={gradientId} gradientUnits="userSpaceOnUse">
            {BADGE.stops.map(([offset, color]) => (
              <stop
                key={offset}
                offset={offset}
                style={{ stopColor: color[0] === "#" ? color : `var(${color})` }}
              />
            ))}
          </linearGradient>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="-100" y="-100" width="1400" height="500">
            {Array.from({ length: length + extra }, (_, i) => (
              <rect
                key={i}
                ref={(el) => {
                  petalRefs.current[i] = el;
                }}
                fill="white"
              />
            ))}
            <circle ref={coreRef} r="0" fill="white" />
          </mask>
        </defs>
        {Array.from({ length }, (_, i) => (
          <rect
            key={i}
            ref={(el) => {
              outlineRefs.current[i] = el;
            }}
            className={
              phase === "wrong"
                ? "fill-danger-soft stroke-danger"
                : cn("fill-card", digits[i] ? "stroke-navy/35" : "stroke-line-strong")
            }
          />
        ))}
        <rect x="-100" y="-100" width="1400" height="500" fill={`url(#${gradientId})`} mask={`url(#${maskId})`} />
        <path
          ref={tickRef}
          d={BADGE.tick}
          pathLength={1}
          strokeDasharray="1 1"
          fill="none"
          strokeWidth={BADGE.tickWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-paper"
          opacity="0"
        />
      </svg>

      <div
        ref={rowRef}
        className={cn("absolute inset-x-0 top-1/2 flex justify-center", length > 4 ? "gap-2 sm:gap-2.5" : "gap-3 sm:gap-3.5")}
        style={{ transform: "translate(0px, -50%)" }}
      >
        {Array.from({ length }, (_, i) => {
          const props = boxProps(i);
          const filled = Boolean(digits[i]);
          return (
            <div
              key={i}
              ref={(el) => {
                cellRefs.current[i] = el;
              }}
              data-code-cell
              className={cn("relative min-w-0", sizeClass)}
            >
              <div
                ref={(el) => {
                  faceRefs.current[i] = el;
                }}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
              >
                <div
                  ref={(el) => {
                    boxRefs.current[i] = el;
                  }}
                  className={cn(
                    "absolute inset-0 rounded-[14px] border shadow-soft transition-[border-color,background-color] duration-150",
                    phase === "wrong"
                      ? "border-danger bg-danger-soft"
                      : filled
                        ? "border-navy/35 bg-card"
                        : "border-line-strong bg-card",
                    disabled && "bg-well opacity-60",
                  )}
                />
                <div className="absolute inset-px overflow-hidden rounded-[13px]">
                  <div
                    ref={(el) => {
                      reelRefs.current[i] = el;
                    }}
                    className="num flex h-full flex-col items-center text-[22px] font-semibold text-ink sm:text-2xl"
                  />
                </div>
                {focused === i && !filled && !locked ? (
                  <span className="absolute left-1/2 top-1/2 h-6 w-0.5 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-ink/70 motion-reduce:animate-none" />
                ) : null}
              </div>
              <input
                {...props}
                type="text"
                inputMode="numeric"
                autoComplete={i === 0 && !masked ? "one-time-code" : "off"}
                disabled={disabled}
                aria-disabled={busy || undefined}
                value={masked && filled ? "•" : digits[i] || ""}
                maxLength={length}
                aria-label={`${ariaLabel}, digit ${i + 1} of ${length}`}
                aria-invalid={phase === "wrong"}
                onFocus={(e) => handleFocus(i, e)}
                onBlur={() => setFocused((now) => (now === i ? null : now))}
                className={cn(
                  "absolute inset-0 size-full rounded-[14px] border-0 bg-transparent p-0 text-center text-lg text-transparent caret-transparent outline-none [-webkit-text-fill-color:transparent] selection:bg-transparent",
                  phase !== "idle" && "opacity-0",
                )}
              />
            </div>
          );
        })}
        <div
          ref={ringRef}
          data-code-ring
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute left-0 top-0 rounded-[14px] border-2 border-navy ring-3 ring-steel-light/40 transition-opacity duration-150",
            focused === null || locked ? "opacity-0" : "opacity-100",
          )}
        />
      </div>

      <p
        data-code-hint
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-2.5 hidden text-center text-xs text-ink/65 transition-opacity duration-150 pointer-coarse:block",
          (focused !== null || locked || digits) && "opacity-0",
        )}
      >
        Tap a box to type
      </p>

      <span role="status" className="sr-only">
        {STATUS[phase]}
      </span>
    </div>
  );
}
