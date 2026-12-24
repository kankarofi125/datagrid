"use client";

import { cn } from "@/lib/cn";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/Icon";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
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
 * The closing motion. React removes the sheet at once, so focus, the PIN pad's key
 * listener and the page behave as before; an inert copy of it plays the exit.
 */
function ExitGhost() {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const overlay = ref.current?.parentElement;
    if (!overlay) return;
    return () => {
      if (
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        document.documentElement.classList.contains("low-data")
      ) {
        return;
      }
      const ghost = overlay.cloneNode(true) as HTMLElement;
      const scrolls = Array.from(overlay.querySelectorAll("*"), (el) => el.scrollTop);
      queueMicrotask(() => {
        // Still there: the effect was only re-run, nothing closed.
        if (overlay.isConnected) return;
        ghost.inert = true;
        ghost.setAttribute("aria-hidden", "true");
        ghost.style.pointerEvents = "none";
        ghost.querySelectorAll("[id], [role]").forEach((el) => {
          el.removeAttribute("id");
          el.removeAttribute("role");
        });
        document.body.appendChild(ghost);
        ghost.querySelectorAll("*").forEach((el, i) => {
          if (scrolls[i]) el.scrollTop = scrolls[i]!;
        });
        ghost.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());

        const backdrop = ghost.children[0] as HTMLElement;
        const panel = ghost.children[1] as HTMLElement;
        const timing = { duration: 200, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" } as const;
        const phone = window.matchMedia("(max-width: 639px)").matches;
        backdrop.animate([{ opacity: 1 }, { opacity: 0 }], timing);
        const exit = panel.animate(
          phone
            ? // Starts where a swipe left it.
              [{ transform: panel.style.transform || "translateY(0)" }, { transform: "translateY(100%)" }]
            : [{ opacity: 1 }, { opacity: 0, transform: "translateY(8px) scale(0.98)" }],
          timing
        );
        const remove = () => ghost.remove();
        exit.finished.then(remove, remove);
      });
    };
  }, []);

  return <span ref={ref} hidden />;
}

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
  // After a drag, adding the entry class back would replay the entrance.
  const [dragged, setDragged] = useState(false);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      const frame = requestAnimationFrame(() => {
        setOffset(0);
        setDraggingUi(false);
        setDragged(false);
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
    setDragged(true);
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
        className="absolute inset-0 transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none"
        style={{
          backgroundColor: `color-mix(in srgb, var(--scrim) ${Math.round(backdropOpacity * 100)}%, transparent)`,
        }}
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
          "relative z-10 flex w-full max-w-lg min-h-0 flex-col border border-line bg-card shadow-lift focus:outline-none",
          "rounded-t-sheet sm:rounded-card",
          "max-h-[min(94dvh,calc(100dvh-8px))] sm:max-h-[88vh]",
          !dragged && "sheet-enter",
          className
        )}
        style={{
          transform: offset ? `translate3d(0, ${offset}px, 0)` : undefined,
          transition: draggingUi
            ? "none"
            : "transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)",
          touchAction: "pan-y",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        {/* Drag handle — mobile */}
        <div
          data-drag-handle
          className="sticky top-0 z-10 cursor-grab rounded-t-sheet bg-card pb-2 pt-3 sm:hidden active:cursor-grabbing"
          aria-hidden
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-line-strong" />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-pb-8 px-4 pb-5 pt-2 sm:p-6 [-webkit-overflow-scrolling:touch]">
          {title && (
            <div
              data-drag-handle
              className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3 sm:mb-5"
            >
              <h2
                id={titleId}
                className="text-[17px] font-semibold tracking-[-0.015em] text-ink sm:text-lg"
              >
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-full bg-well text-ink hover:bg-info-soft"
              >
                <Icon name="x" size={18} />
              </button>
            </div>
          )}
          {children}
        </div>
      </div>
      <ExitGhost />
    </div>
  );

  return typeof document === "undefined"
    ? null
    : createPortal(sheet, document.body);
}
