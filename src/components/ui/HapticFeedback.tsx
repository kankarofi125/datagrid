"use client";

import { useEffect } from "react";
import { triggerHaptic, type HapticKind } from "@/lib/haptics";

const HAPTIC_KINDS = new Set<HapticKind>([
  "selection",
  "tap",
  "key",
  "navigation",
  "success",
  "error",
]);

const CONTROL_SELECTOR = 'button, [role="button"], [role="switch"], [data-haptic]';
const IGNORE_ANCESTOR_SELECTOR = "[data-menu-drag], [data-drag-handle]";
const MOVE_SLOP_PX = 8;
const MAX_TAP_DURATION_MS = 450;

type ActiveGesture = {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  control: HTMLElement;
  kind: HapticKind;
  moved: boolean;
};

function resolveControl(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  if (target.closest(IGNORE_ANCESTOR_SELECTOR)) return null;

  const control = target.closest<HTMLElement>(CONTROL_SELECTOR);
  if (!control || control.dataset.haptic === "none") return null;
  if (
    (control instanceof HTMLButtonElement && control.disabled) ||
    control.getAttribute("aria-disabled") === "true"
  ) {
    return null;
  }
  return control;
}

function resolveKind(control: HTMLElement): HapticKind {
  const requested = control.dataset.haptic;
  if (requested && HAPTIC_KINDS.has(requested as HapticKind)) {
    return requested as HapticKind;
  }
  if (control.getAttribute("role") === "switch") {
    return "selection";
  }
  return "tap";
}

export function HapticFeedback() {
  useEffect(() => {
    let active: ActiveGesture | null = null;

    const clear = () => {
      active = null;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || !event.isPrimary) return;

      const control = resolveControl(event.target);
      if (!control) {
        active = null;
        return;
      }

      const kind = resolveKind(control);

      // Don't buzz when tapping the tab you are already on
      if (
        kind === "navigation" &&
        control.getAttribute("aria-current") === "page"
      ) {
        active = null;
        return;
      }

      // Keypad digits fire immediately on finger contact for zero-latency mechanical feel
      if (kind === "key") {
        triggerHaptic("key");
        active = null;
        return;
      }

      active = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTime: performance.now(),
        control,
        kind,
        moved: false,
      };
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!active || event.pointerId !== active.pointerId || active.moved) {
        return;
      }
      const dx = event.clientX - active.startX;
      const dy = event.clientY - active.startY;
      if (dx * dx + dy * dy > MOVE_SLOP_PX * MOVE_SLOP_PX) {
        active.moved = true;
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!active || event.pointerId !== active.pointerId) return;
      const gesture = active;
      active = null;

      if (gesture.moved) return;
      if (performance.now() - gesture.startTime > MAX_TAP_DURATION_MS) return;

      // Only vibrate if the finger lifted cleanly inside the same control (not dragged off)
      if (!(event.target instanceof Node) || !gesture.control.contains(event.target)) {
        return;
      }

      triggerHaptic(gesture.kind);
    };

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerup", onPointerUp, { passive: true });
    document.addEventListener("pointercancel", clear, { passive: true });
    window.addEventListener("scroll", clear, { capture: true, passive: true });

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", clear);
      window.removeEventListener("scroll", clear, { capture: true });
    };
  }, []);

  return null;
}
