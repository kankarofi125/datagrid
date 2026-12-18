"use client";

import { useEffect, useRef, useState } from "react";

export type MobileScrollChromeState = {
  /** Current clamped vertical scroll offset in px. */
  scrollY: number;
  /** True once user has scrolled past the initial resting band. */
  scrolled: boolean;
  /** True when actively scrolled down enough to compact labels into minimal orbs. */
  condensed: boolean;
  /** True when header pills should gracefully tuck away (deep downward scroll or active text input). */
  tucked: boolean;
};

/**
 * Tracks mobile scroll position, direction, and active form input focus
 * with iOS rubber-band clamping and hysteresis so floating header pills
 * never flicker or obstruct reading/typing.
 */
export function useMobileScrollChrome(opts?: {
  /** Scroll offset (px) before switching to floating glass elevation. Default 16. */
  floatThreshold?: number;
  /** Scroll offset (px) before tucking away on sustained downward scroll. Default 420. */
  tuckThreshold?: number;
  /** Keep pills visible even on deep scroll (e.g. when a popover/menu is open). */
  forceVisible?: boolean;
  /** Reset scroll chrome cleanly on route change (pass pathname). */
  resetKey?: string;
}): MobileScrollChromeState {
  const floatThreshold = opts?.floatThreshold ?? 16;
  const tuckThreshold = opts?.tuckThreshold ?? 420;
  const forceVisible = Boolean(opts?.forceVisible);
  const resetKey = opts?.resetKey;

  const [state, setState] = useState<MobileScrollChromeState>({
    scrollY: 0,
    scrolled: false,
    condensed: false,
    tucked: false,
  });

  const lastYRef = useRef(0);
  const accumDownRef = useRef(0);
  const accumUpRef = useRef(0);
  const inputFocusedRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    function isEditableTarget(el: EventTarget | null): boolean {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      if (tag === "TEXTAREA" || tag === "SELECT") return true;
      if (tag === "INPUT") {
        const type = (el as HTMLInputElement).type.toLowerCase();
        return !["checkbox", "radio", "button", "submit", "reset", "range"].includes(type);
      }
      return el.isContentEditable;
    }

    function compute(nextInputFocused?: boolean) {
      if (typeof nextInputFocused === "boolean") {
        inputFocusedRef.current = nextInputFocused;
      }

      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const y = Math.max(0, Math.min(window.scrollY, maxScroll));
      const delta = y - lastYRef.current;

      if (delta > 0) {
        accumDownRef.current += delta;
        accumUpRef.current = 0;
      } else if (delta < 0) {
        accumUpRef.current += Math.abs(delta);
        accumDownRef.current = 0;
      }
      lastYRef.current = y;

      const scrolled = y > floatThreshold;

      setState((prev) => {
        let condensed = prev.condensed;
        let tucked = prev.tucked;

        if (y <= floatThreshold) {
          condensed = false;
          tucked = false;
        } else {
          if (accumDownRef.current > 20 && y > 36) {
            condensed = true;
          } else if (accumUpRef.current > 18) {
            condensed = false;
          }

          if (accumDownRef.current > 44 && y > tuckThreshold) {
            tucked = true;
          } else if (accumUpRef.current > 14 || y <= tuckThreshold * 0.7) {
            tucked = false;
          }
        }

        // Always tuck when user is actively typing on mobile (soft keyboard open)
        const finalTucked = forceVisible
          ? false
          : (inputFocusedRef.current && y > 8) || tucked;

        if (
          prev.scrolled === scrolled &&
          prev.condensed === condensed &&
          prev.tucked === finalTucked &&
          Math.abs(prev.scrollY - y) < 8
        ) {
          return prev;
        }

        return {
          scrollY: Math.round(y),
          scrolled,
          condensed: forceVisible ? false : condensed,
          tucked: finalTucked,
        };
      });
    }

    function onScroll() {
      if (rafRef.current != null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        compute();
      });
    }

    function onFocusIn(e: FocusEvent) {
      if (isEditableTarget(e.target)) {
        compute(true);
      }
    }

    function onFocusOut() {
      // Wait a micro-tick to see if focus moved to another input
      window.setTimeout(() => {
        compute(isEditableTarget(document.activeElement));
      }, 60);
    }

    // Initial sync & route-change reset
    accumDownRef.current = 0;
    accumUpRef.current = 0;
    lastYRef.current = Math.max(0, window.scrollY);
    compute(isEditableTarget(document.activeElement));

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", onFocusOut, true);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [floatThreshold, tuckThreshold, forceVisible, resetKey]);

  return state;
}
