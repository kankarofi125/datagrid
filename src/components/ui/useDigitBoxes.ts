"use client";

import {
  useEffect,
  useRef,
  type ChangeEvent,
  type ClipboardEvent,
  type FocusEvent,
  type KeyboardEvent,
} from "react";

type Options = {
  /** The value, digits only, at most `length` long. */
  digits: string;
  length: number;
  autoFocus?: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  /** Called once when every digit is filled (typing or paste). */
  onComplete?: (value: string) => void;
  /** Move to the next box at once instead of on the next frame, so very fast keys are not lost. */
  instantFocus?: boolean;
  /** Ignore typing, paste, backspace and arrows while the inputs stay focused. */
  locked?: boolean;
  /** Never scroll the page when moving focus from script. */
  preventScroll?: boolean;
};

/**
 * Input logic for one-input-per-digit fields: typing, paste, autofill into one
 * cell, backspace, arrows, a single onComplete per full value and autofocus.
 */
export function useDigitBoxes({
  digits,
  length,
  autoFocus,
  disabled,
  onChange,
  onComplete,
  instantFocus,
  locked,
  preventScroll,
}: Options) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const completedRef = useRef("");

  function focusBox(index: number) {
    const box = refs.current[Math.max(0, Math.min(index, length - 1))];
    if (preventScroll) box?.focus({ preventScroll: true });
    else box?.focus();
  }

  useEffect(() => {
    if (digits.length < length) {
      completedRef.current = "";
    }
  }, [digits, length]);

  useEffect(() => {
    if (!autoFocus || disabled) return;
    const idx = Math.min(digits.length, length - 1);
    const t = window.setTimeout(() => focusBox(idx), 40);
    return () => window.clearTimeout(t);
    // Focus once when the field mounts / becomes enabled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus, disabled]);

  function applyValue(next: string, focusIndex?: number) {
    const cleaned = next.replace(/\D/g, "").slice(0, length);
    onChange(cleaned);
    if (cleaned.length === length) {
      if (completedRef.current !== cleaned) {
        completedRef.current = cleaned;
        onComplete?.(cleaned);
      }
    } else {
      completedRef.current = "";
    }
    if (typeof focusIndex === "number") {
      const move = () => focusBox(focusIndex);
      if (instantFocus) move();
      else window.requestAnimationFrame(move);
    }
  }

  function handleChange(index: number, raw: string) {
    if (locked) return;
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      applyValue(digits.slice(0, index) + digits.slice(index + 1), index);
      return;
    }
    // Multi-digit (paste or autofill into one cell) fills from this index
    if (cleaned.length > 1) {
      const merged = (digits.slice(0, index) + cleaned)
        .replace(/\D/g, "")
        .slice(0, length);
      applyValue(merged, Math.min(merged.length, length - 1));
      return;
    }
    if (index > digits.length) {
      applyValue((digits + cleaned).slice(0, length), digits.length + 1);
      return;
    }
    const next = (
      digits.slice(0, index) +
      cleaned +
      digits.slice(index + 1)
    )
      .replace(/\D/g, "")
      .slice(0, length);
    applyValue(next, Math.min(index + 1, length - 1));
  }

  function handleKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (locked) {
      // Tab, Enter and shortcuts still work.
      if (/^(Backspace|Delete|Arrow(Left|Right|Up|Down))$/.test(e.key)) e.preventDefault();
      return;
    }
    if (e.key === "Backspace") {
      e.preventDefault();
      if (digits[index]) {
        applyValue(digits.slice(0, index) + digits.slice(index + 1), index);
      } else if (index > 0) {
        applyValue(
          digits.slice(0, index - 1) + digits.slice(index),
          index - 1
        );
      }
      return;
    }
    if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      focusBox(index - 1);
    }
    if (e.key === "ArrowRight" && index < length - 1) {
      e.preventDefault();
      focusBox(index + 1);
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    if (locked) return;
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, length);
    if (!pasted) return;
    applyValue(pasted, Math.min(pasted.length, length - 1));
  }

  /** Ref and event handlers for the input at `index`. */
  function boxProps(index: number) {
    return {
      ref: (el: HTMLInputElement | null) => {
        refs.current[index] = el;
      },
      onChange: (e: ChangeEvent<HTMLInputElement>) => handleChange(index, e.target.value),
      onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => handleKeyDown(index, e),
      onPaste: handlePaste,
      onFocus: (e: FocusEvent<HTMLInputElement>) => e.target.select(),
    };
  }

  return { refs, boxProps, focusBox };
}
