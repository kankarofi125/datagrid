"use client";

import { cn } from "@/lib/cn";
import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent,
} from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  className?: string;
};

const DISMISS_PX = 96;
const DISMISS_VELOCITY = 0.45; // px/ms
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible bottom sheet (mobile) / centered dialog (sm+).
 * Manages focus trap + return focus, Esc dismiss, and mobile swipe-down.
 */
export function Sheet({ open, onClose, title, children, className }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const startY = useRef(0);
  const startT = useRef(0);
  const dragging = useRef(false);
  const [offset, setOffset] = useState(0);
  const [draggingUi, setDraggingUi] = useState(false);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      const frame = requestAnimationFrame(() => {
        setOffset(0);
        setDraggingUi(false);
      });
      return () => cancelAnimationFrame(frame);
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    // Move focus into the dialog if it isn't already inside (e.g. autofocus input).
    const focusFrame = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      if (!panel.contains(document.activeElement)) {
        panel.focus({ preventScroll: true });
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) {
          e.preventDefault();
          panelRef.current.focus();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || active === panelRef.current) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected) {
        prev.focus({ preventScroll: true });
      }
    };
  }, [open]);

  const endDrag = useCallback((clientY: number) => {
    if (!dragging.current) return;
    dragging.current = false;
    setDraggingUi(false);
    const dy = Math.max(0, clientY - startY.current);
    const dt = Math.max(1, Date.now() - startT.current);
    const velocity = dy / dt;
    if (dy > DISMISS_PX || velocity > DISMISS_VELOCITY) {
      setOffset(0);
      onCloseRef.current();
    } else {
      setOffset(0);
    }
  }, []);

  function onTouchStart(e: TouchEvent) {
    const target = e.target as HTMLElement;
    if (!target.closest("[data-drag-handle]")) return;
    const t = e.touches[0];
    if (!t) return;
    dragging.current = true;
    setDraggingUi(true);
    startY.current = t.clientY;
    startT.current = Date.now();
  }

  function onTouchMove(e: TouchEvent) {
    if (!dragging.current) return;
    const t = e.touches[0];
    if (!t) return;
    const dy = Math.max(0, t.clientY - startY.current);
    setOffset(dy);
    if (dy > 4) e.preventDefault();
  }

  function onTouchEnd(e: TouchEvent) {
    const t = e.changedTouches[0];
    endDrag(t?.clientY ?? startY.current);
  }

  if (!open) return null;

  const backdropOpacity = Math.max(0.18, 0.54 * (1 - offset / 320));

  const sheet = (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        aria-hidden="true"
        className="absolute inset-0 backdrop-blur-[3px] transition-opacity"
        style={{ backgroundColor: `rgba(10, 34, 25, ${backdropOpacity})` }}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : "Dialog"}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        className={cn(
          "relative z-10 flex w-full max-w-lg min-h-0 flex-col border border-line bg-paper shadow-[0_28px_70px_-24px_rgba(7,31,23,.55)] focus:outline-none",
          "rounded-t-[24px] sm:rounded-2xl",
          "max-h-[min(94dvh,calc(100dvh-8px))] sm:max-h-[88vh]",
          !draggingUi && "sheet-enter",
          className
        )}
        style={{
          transform: offset ? `translate3d(0, ${offset}px, 0)` : undefined,
          transition: draggingUi
            ? "none"
            : "transform 0.28s cubic-bezier(0.16, 1, 0.3, 1)",
          touchAction: "pan-y",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        {/* Drag handle — mobile */}
        <div
          data-drag-handle
          className="sticky top-0 z-10 cursor-grab rounded-t-[24px] bg-paper pb-1 pt-3 sm:hidden active:cursor-grabbing"
          aria-hidden
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-ink/22" />
          <p className="mt-1.5 text-center font-mono-num text-[9px] tracking-[0.14em] text-ink/38">
            SWIPE DOWN TO CLOSE
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-pb-8 px-4 pb-5 pt-2 sm:p-6 [-webkit-overflow-scrolling:touch]">
          {title && (
            <div
              data-drag-handle
              className="mb-4 flex items-center justify-between gap-3 border-b border-line/70 pb-3 sm:mb-5"
            >
              <h2
                id={titleId}
                className="font-display text-[22px] text-ink sm:text-2xl"
              >
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="pressable inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-2.5 text-xs font-semibold text-ink/70 transition hover:border-ink/25 hover:text-ink"
              >
                <svg
                  viewBox="0 0 16 16"
                  className="h-3.5 w-3.5"
                  fill="none"
                  aria-hidden
                >
                  <path
                    d="M4 4l8 8M12 4l-8 8"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="font-mono-num text-[10px] uppercase tracking-wider">
                  Close
                </span>
              </button>
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );

  return typeof document === "undefined"
    ? null
    : createPortal(sheet, document.body);
}
