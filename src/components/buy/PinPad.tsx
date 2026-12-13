"use client";

import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { triggerHaptic } from "@/lib/haptics";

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
}: {
  value: string;
  onChange: (v: string) => void;
  maxLength?: number;
  disabled?: boolean;
  denied?: boolean;
  onDeniedReset?: () => void;
  onComplete?: (pin: string) => void;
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
    <motion.div
      animate={controls}
      className={cn(
        "rounded-2xl border p-3 transition-colors duration-200",
        showDenial
          ? "border-danger bg-danger/[0.06] shadow-[0_0_0_3px_rgba(229,72,77,.08)]"
          : "border-transparent bg-transparent"
      )}
      aria-invalid={showDenial}
    >
      <div
        className="mb-3.5 flex justify-center gap-2.5"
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
                "flex h-10 w-10 items-center justify-center rounded-xl border font-mono-num text-lg font-semibold transition-all duration-150",
                showDenial
                  ? "border-danger/45 bg-white text-danger"
                  : filled
                    ? "scale-[1.03] border-green/40 bg-green/[0.08] text-green-deep shadow-[0_4px_12px_-8px_rgba(22,134,83,.7)]"
                    : isNext
                      ? "border-green/50 bg-white text-ink/30 ring-2 ring-green/10"
                      : "border-line bg-white text-ink/22"
              )}
            >
              {filled ? "•" : ""}
            </span>
          );
        })}
      </div>
      <div className="mx-auto grid max-w-[272px] grid-cols-3 gap-2">
        {KEYS.map((k, i) => (
          <button
            key={`${k}-${i}`}
            type="button"
            disabled={disabled || denialLocked || k === ""}
            onClick={() => press(k)}
            data-haptic="key"
            className={cn(
              "pressable font-mono-num h-14 rounded-xl text-xl font-semibold transition-[transform,background-color,border-color,box-shadow] duration-100",
              k === ""
                ? "invisible"
                : showDenial
                  ? "border border-danger/25 bg-white text-danger"
                  : pressedKey === k
                    ? "scale-95 border border-green bg-green/12 text-green-deep"
                    : "border border-line bg-white text-ink shadow-[0_1px_0_rgba(14,33,26,.04)] hover:border-green/35 hover:bg-green/[0.03] active:bg-green/10"
            )}
            aria-label={k === "⌫" ? "Delete digit" : `Digit ${k}`}
          >
            {k}
          </button>
        ))}
      </div>
      <p className="mt-2.5 hidden text-center font-mono-num text-[10px] tracking-wide text-ink/40 sm:block">
        Tap keypad or type 0–9 on your keyboard
      </p>
    </motion.div>
  );
}
