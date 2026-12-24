"use client";

import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { triggerHaptic } from "@/lib/haptics";
import { Icon } from "@/components/ui/Icon";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

export function PinPad({
  value,
  onChange,
  maxLength = 4,
  disabled,
  denied = false,
  onDeniedReset,
  /** Fires once the full PIN is entered (e.g. auto-submit a purchase). */
  onComplete,
  message,
  below,
}: {
  value: string;
  onChange: (v: string) => void;
  maxLength?: number;
  disabled?: boolean;
  denied?: boolean;
  onDeniedReset?: () => void;
  onComplete?: (pin: string) => void;
  /** Error shown under the dots (wrong PIN, attempts left, lockout). */
  message?: string | null;
  /** Sits between the dots and the keys, where it is seen without scrolling. */
  below?: React.ReactNode;
}) {
  const controls = useAnimationControls();
  const reduced = useReducedMotion();
  const [showDenial, setShowDenial] = useState(false);
  const [denialLocked, setDenialLocked] = useState(false);
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onDeniedResetRef = useRef(onDeniedReset);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
    onDeniedResetRef.current = onDeniedReset;
    onCompleteRef.current = onComplete;
  }, [value, onChange, onDeniedReset, onComplete]);

  useEffect(() => {
    if (!denied) {
      const frame = window.requestAnimationFrame(() => {
        setShowDenial(false);
        setDenialLocked(false);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    const frame = window.requestAnimationFrame(() => {
      setShowDenial(true);
      setDenialLocked(true);
      triggerHaptic("error");
      if (!reduced) {
        void controls.start({
          x: [0, -9, 8, -6, 5, -3, 0],
          transition: { duration: 0.42, ease: "easeOut" },
        });
      }
    });

    const clearPin = window.setTimeout(() => onChangeRef.current(""), 180);
    const unlock = window.setTimeout(() => {
      setShowDenial(false);
      setDenialLocked(false);
    }, 560);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(clearPin);
      window.clearTimeout(unlock);
    };
  }, [controls, denied, reduced]);

  const press = useCallback(
    (k: string) => {
      if (disabled || denialLocked) return;
      if (denied) onDeniedResetRef.current?.();
      const current = valueRef.current;
      if (k === "⌫") {
        onChangeRef.current(current.slice(0, -1));
        return;
      }
      if (k === "") return;
      if (current.length >= maxLength) return;
      const next = current + k;
      onChangeRef.current(next);
      if (next.length === maxLength) {
        window.setTimeout(() => onCompleteRef.current?.(next), 0);
      }
    },
    [denied, denialLocked, disabled, maxLength]
  );

  // Allow desktop users to type their PIN directly on a physical keyboard.
  useEffect(() => {
    if (disabled || denialLocked) return;
    let flashTimer: number | undefined;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        setPressedKey(e.key);
        window.clearTimeout(flashTimer);
        flashTimer = window.setTimeout(() => setPressedKey(null), 130);
        press(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        setPressedKey("⌫");
        window.clearTimeout(flashTimer);
        flashTimer = window.setTimeout(() => setPressedKey(null), 130);
        press("⌫");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(flashTimer);
    };
  }, [disabled, denialLocked, press]);

  return (
    <motion.div animate={controls} aria-invalid={showDenial}>
      <div
        className="flex h-8 items-center justify-center gap-4"
        aria-label={`PIN entry, ${value.length} of ${maxLength} digits entered`}
        aria-live="polite"
      >
        {Array.from({ length: maxLength }).map((_, i) => {
          const filled = i < value.length;
          const isNext = i === value.length && !disabled && !showDenial;
          return (
            <span
              key={i}
              className={cn(
                "relative h-4 w-4 rounded-full border-2 transition-all duration-150",
                showDenial
                  ? "border-danger bg-danger"
                  : filled
                    ? "scale-110 border-ink bg-ink"
                    : isNext
                      ? "border-brand bg-card"
                      : "border-line-strong bg-card"
              )}
            >
              {/* Pops over the empty ring, so the dot never blinks out. */}
              {filled && !showDenial && <span className="pop absolute -inset-0.5 rounded-full bg-ink [--i:0]" />}
            </span>
          );
        })}
      </div>
      {/* The icon runs with the text, so it stays beside the first word when the line wraps. */}
      {message && (
        <p role="alert" className="rise mx-auto mt-1 max-w-[300px] text-balance text-center text-[13px] font-medium text-danger">
          <Icon name="alert" size={15} className="mr-1.5 inline-block align-[-3px]" />
          {message}
        </p>
      )}
      {below}
      <div className="mx-auto mt-3 grid max-w-[300px] grid-cols-3 gap-2">
        {KEYS.map((k, i) => (
          <button
            key={`${k}-${i}`}
            type="button"
            disabled={disabled || denialLocked || k === ""}
            onClick={() => press(k)}
            data-haptic="key"
            className={cn(
              "pressable num grid h-14 place-items-center rounded-control text-2xl font-semibold transition-[transform,background-color] duration-100 disabled:opacity-60",
              k === ""
                ? "invisible"
                : showDenial
                  ? "bg-danger-soft text-danger"
                  : pressedKey === k
                    ? "scale-95 bg-info-soft text-ink"
                    : "bg-well text-ink hover:bg-info-soft active:bg-info-soft"
            )}
            aria-label={k === "⌫" ? "Delete digit" : `Digit ${k}`}
          >
            {k === "⌫" ? <Icon name="arrow-left" size={24} /> : k}
          </button>
        ))}
      </div>
      <p className="mt-2 hidden text-center text-[11px] text-ink/60 sm:block">
        You can also type on your keyboard
      </p>
    </motion.div>
  );
}
