"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
} from "react";
import { Icon } from "@/components/ui/Icon";
import { useDigitBoxes } from "@/components/ui/useDigitBoxes";
import { DONE_MARK } from "@/lib/arrival";
import { cn } from "@/lib/cn";
import { closeTouchKeyboard, hasTouchKeyboard } from "@/lib/touch-keyboard";

export type CodePhase = "idle" | "checking" | "wrong" | "done";

/** The boxes glide into the mark (0.45 s), then the light has gone round once. */
export const CODE_CHECK_MIN_MS = 800;
/** The light settles in the last square and the tick is drawn. */
export const CODE_DONE_MS = 620;
/** The boxes glide back and shake, before the digits go. */
const WRONG_MS = 760;

const STATUS: Record<CodePhase, string> = {
  idle: "",
  checking: "Checking",
  wrong: "Incorrect",
  done: "Confirmed",
};

/** Which square of the mark each box becomes: top left, top right, bottom left, bottom right. */
const SQUARE_OF: Record<number, number[]> = { 4: [0, 1, 2, 3], 6: [0, 0, 1, 2, 3, 3] };
/** The light goes round clockwise. */
export const TURN = [0, 1, 3, 2];

/** When a PIN step last ended with the cursor still in its boxes. */
let leftPinTypingAt = -Infinity;

type Box = { x: number; y: number; w: number; h: number; r: number };

/** Four boxes stand as the mark already; six stand in a row. */
function resting(length: number, width: number, tight: boolean): { height: number; boxes: Box[] } {
  if (length === 4) {
    const size = tight ? 68 : 86;
    const gap = tight ? 10 : 13;
    const left = (width - 2 * size - gap) / 2;
    return {
      height: 2 * size + gap,
      boxes: [0, 1, 2, 3].map((i) => ({
        x: left + (i % 2) * (size + gap),
        y: Math.floor(i / 2) * (size + gap),
        w: size,
        h: size,
        r: size * 0.22,
      })),
    };
  }
  const gap = 7;
  const w = Math.min(56, (width - gap * (length - 1)) / length);
  const h = 66;
  const height = Math.max(h, 2 * DONE_MARK.square + DONE_MARK.gap);
  const left = (width - w * length - gap * (length - 1)) / 2;
  return {
    height,
    boxes: Array.from({ length }, (_, i) => ({ x: left + i * (w + gap), y: (height - h) / 2, w, h, r: 16 })),
  };
}

function gathered(length: number, width: number, height: number): Box[] {
  const { square, gap, radius } = DONE_MARK;
  const side = 2 * square + gap;
  return (SQUARE_OF[length] ?? []).map((to) => ({
    x: (width - side) / 2 + (to % 2) * (square + gap),
    y: (height - side) / 2 + Math.floor(to / 2) * (square + gap),
    w: square,
    h: square,
    r: radius,
  }));
}

/**
 * One box per digit, for codes and PINs. A PIN's four boxes are the mark: each digit
 * fills a square and the last one is the lit one. While it is checked the boxes gather
 * into the mark and the light goes round; when it is right the light settles with a tick.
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
}: {
  length: 4 | 6 | number;
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  phase: CodePhase;
  /** The boxes are back and have shaken: clear the value and set phase "idle". */
  onWrongEnd?: () => void;
  masked?: boolean;
  /** Computers only: on a phone the keyboard waits for a tap on the boxes. */
  autoFocus?: boolean;
  disabled?: boolean;
  "aria-label": string;
}) {
  const digits = value.replace(/\D/g, "").slice(0, length);
  // The inputs stay enabled during a check, so on a computer the cursor stays where it is.
  const busy = phase !== "idle";
  const { refs, boxProps, focusBox } = useDigitBoxes({
    digits,
    length,
    autoFocus: autoFocus && !hasTouchKeyboard(),
    disabled,
    locked: busy,
    preventScroll: true,
    onChange: (next) => {
      if (next.length > digits.length) window.dispatchEvent(new Event("datagrid:key"));
      onChange(next);
    },
    onComplete,
    instantFocus: true,
  });

  const rootRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<{ width: number; tight: boolean } | null>(null);
  const [focused, setFocused] = useState<number | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const width = root.clientWidth;
      const tight = window.innerHeight < 560;
      setRoom((was) => (was?.width === width && was.tight === tight ? was : { width, tight }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(root);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const together = phase === "checking" || phase === "done";
  const { height, boxes } = resting(length, room?.width ?? 360, room?.tight ?? false);
  const places = together ? gathered(length, room?.width ?? 360, height) : boxes;

  /* Nothing to type for now: put a phone's keyboard away, so the check has the whole screen. */
  const noTyping = disabled || phase === "checking";
  useEffect(() => {
    if (noTyping) void closeTouchKeyboard();
  }, [noTyping]);

  /* From one PIN step to the next the customer is still typing: leave the keyboard up. */
  useLayoutEffect(() => {
    if (!masked) return;
    const inputs = refs.current;
    if (hasTouchKeyboard() && performance.now() - leftPinTypingAt < 100) focusBox(0);
    return () => {
      if (inputs.includes(document.activeElement as HTMLInputElement)) leftPinTypingAt = performance.now();
    };
    // Only when the step appears and when it goes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wrongEnd = useRef(onWrongEnd);
  const before = useRef<CodePhase>("idle");
  useLayoutEffect(() => {
    wrongEnd.current = onWrongEnd;
  });
  useEffect(() => {
    const from = before.current;
    before.current = phase;
    if (phase === "wrong") {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!calm) {
        rootRef.current?.animate(
          { transform: ["none", "translateX(-9px)", "translateX(8px)", "translateX(-5px)", "translateX(3px)", "none"] },
          { duration: 380, delay: from === "checking" ? 260 : 0, easing: "ease-in-out" }
        );
      }
      const timer = window.setTimeout(() => wrongEnd.current?.(), WRONG_MS);
      return () => window.clearTimeout(timer);
    }
    // Start again at the first box (on a phone, at the next tap).
    if (phase === "idle" && from === "wrong" && !disabled && !hasTouchKeyboard()) focusBox(0);
    // Runs on phase changes only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  /** A tap anywhere starts at the first empty box. A filled one can be tapped to change it. */
  function handlePress(e: MouseEvent<HTMLDivElement>) {
    const box = refs.current.indexOf(e.target as HTMLInputElement);
    if (!busy && (disabled || (box >= 0 && box <= digits.length))) return;
    e.preventDefault();
    if (!busy) focusBox(digits.length);
  }

  const squares = SQUARE_OF[length] ?? [];

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={ariaLabel}
      onMouseDown={handlePress}
      className={cn("relative w-full", disabled && "opacity-55")}
      style={{ height }}
    >
      {room &&
        places.map((box, i) => {
          const filled = Boolean(digits[i]);
          const square = squares[i] ?? 0;
          const lit = square === 3;
          const solid = together || (masked && filled && phase !== "wrong");
          return (
            <div
              key={i}
              data-code-box
              data-done-square={phase === "done" && squares.indexOf(square) === i ? square : undefined}
              className={cn(
                "code-box absolute left-0 top-0 grid place-items-center overflow-hidden border-2",
                phase === "wrong"
                  ? "border-danger bg-danger-soft"
                  : phase === "checking"
                    ? "code-light border-transparent bg-forest"
                    : solid
                      ? cn("border-transparent", lit ? "bg-brand" : "bg-forest")
                      : focused === i
                        ? "border-forest bg-card"
                        : cn("bg-card", filled ? "border-forest/50" : "border-line-strong")
              )}
              style={
                {
                  width: box.w,
                  height: box.h,
                  borderRadius: box.r,
                  transform: `translate(${box.x}px, ${box.y}px)`,
                  "--turn": TURN[square],
                } as React.CSSProperties
              }
            >
              <input
                {...boxProps(i)}
                type="text"
                inputMode="numeric"
                autoComplete={i === 0 && !masked ? "one-time-code" : "off"}
                value={masked && filled ? "•" : (digits[i] ?? "")}
                maxLength={length}
                disabled={disabled}
                aria-disabled={busy || undefined}
                aria-label={`${ariaLabel}, digit ${i + 1} of ${length}`}
                aria-invalid={phase === "wrong" || undefined}
                onFocus={(e: FocusEvent<HTMLInputElement>) => {
                  boxProps(i).onFocus(e);
                  setFocused(i);
                }}
                onBlur={() => setFocused(null)}
                className={cn(
                  "num absolute inset-0 h-full w-full bg-transparent text-center text-[26px] font-bold caret-transparent outline-none focus:outline-none focus-visible:outline-none",
                  masked || together ? "text-transparent selection:bg-transparent selection:text-transparent" : "text-ink selection:bg-transparent selection:text-ink"
                )}
              />
              {focused === i && !filled && !busy && (
                <span aria-hidden className="pulse-dot h-2.5 w-2.5 rounded-[3px] bg-forest" />
              )}
              {phase === "done" && lit && squares.indexOf(3) === i && (
                <Icon name="check" size={DONE_MARK.square * 0.6} strokeWidth={3} className="draw-tick relative text-on-brand" />
              )}
            </div>
          );
        })}

      <span role="status" className="sr-only">
        {STATUS[phase]}
      </span>
    </div>
  );
}
