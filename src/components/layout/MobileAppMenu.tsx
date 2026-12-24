"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type TouchEvent,
} from "react";
import { ThemePicker } from "@/components/theme/ThemeControls";
import { Glyph } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import { formatKycTierLabel, getUserInitials } from "@/components/layout/app-nav";
import { HELP, isAt, MORE, onOpenAppMenu, PROFILE, type Place } from "@/components/layout/places";
import { performClientLogout } from "@/lib/auth/client-logout";
import { cn } from "@/lib/cn";
import { resolveAuthDestination } from "@/lib/domains";
import { formatPhoneDisplay } from "@/lib/phone";
import { step } from "@/components/layout/motion";

const DISMISS_PX = 84;
const DISMISS_VELOCITY = 0.45;
const CLOSE_ANIMATION_MS = 230;

let cachedDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (cachedDisplayTransition !== undefined) return cachedDisplayTransition;
  if (
    typeof window === "undefined" ||
    !window.CSS?.supports?.("transition-behavior", "allow-discrete") ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText =
    "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = "none";
  cachedDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return cachedDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.CSS?.supports?.("overlay", "auto")) &&
    canTransitionDisplay()
  );
}

export function MobileAppMenu({
  phone,
  name,
  kycTier,
}: {
  phone?: string;
  name?: string;
  kycTier?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => onOpenAppMenu(() => setOpen(true)), []);
  const onClose = useCallback(() => setOpen(false), []);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const prevPathRef = useRef(pathname);
  const startYRef = useRef(0);
  const startTRef = useRef(0);
  const draggingRef = useRef(false);

  const [dragY, setDragY] = useState(0);
  const [draggingUi, setDraggingUi] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const initials = getUserInitials(name, phone);
  const displayName = name?.trim() || "DataGrid member";
  const formattedPhone = phone ? formatPhoneDisplay(phone) : "";
  const tierLabel = formatKycTierLabel(kycTier);

  const forceCloseDialogDom = useCallback(() => {
    if (closeTimerRef.current != null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    closingRef.current = false;
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.removeAttribute("data-closing");
    if (dialog.open) {
      dialog.close();
    }
  }, []);

  /**
   * Synchronously closes the native top-layer <dialog> with zero timer delay.
   * Used on every navigation <Link> tap so the modal top layer never lingers
   * over the destination page or intercepts clicks during client transitions.
   */
  const closeImmediately = useCallback(() => {
    const dialog = dialogRef.current;
    const wasOpen = Boolean(dialog?.open);
    forceCloseDialogDom();
    setDragY(0);
    setDraggingUi(false);
    // If dialog.open was true, dialog.close() dispatches the native `close`
    // event which calls onCloseRef.current(). Call directly only if already closed.
    if (!wasOpen) {
      onCloseRef.current();
    }
  }, [forceCloseDialogDom]);

  const requestClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open) {
      forceCloseDialogDom();
      onCloseRef.current();
      return;
    }
    if (closingRef.current) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Browsers supporting CSS `overlay` + discrete `display` transitions animate
    // top-layer exits natively after dialog.close(), releasing top-layer inertness
    // immediately with no JS timer needed.
    if (prefersReduced || supportsTopLayerExit()) {
      forceCloseDialogDom();
      return;
    }

    closingRef.current = true;
    dialog.setAttribute("data-closing", "true");
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      forceCloseDialogDom();
    }, CLOSE_ANIMATION_MS);
  }, [forceCloseDialogDom]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (closeTimerRef.current != null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      closingRef.current = false;
      dialog.removeAttribute("data-closing");
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open || closingRef.current || closeTimerRef.current != null) {
      forceCloseDialogDom();
    }
  }, [open, forceCloseDialogDom]);

  // Safety net: any route transition (Link click, Back button, or programmatic nav)
  // immediately dismisses the top-layer dialog so it can never strand invisibly.
  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;
    if (
      dialogRef.current?.open ||
      closingRef.current ||
      closeTimerRef.current != null
    ) {
      forceCloseDialogDom();
    }
  }, [pathname, forceCloseDialogDom]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const onCancel = (e: Event) => {
      if (e.cancelable && !supportsTopLayerExit()) {
        e.preventDefault();
        requestClose();
      }
    };

    const onCloseEvent = () => {
      if (closeTimerRef.current != null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      closingRef.current = false;
      dialog.removeAttribute("data-closing");
      setDragY(0);
      setDraggingUi(false);
      onCloseRef.current();
    };

    // Light-dismiss fallback only for browsers without native `closedby="any"` (e.g. Safari)
    const supportsClosedBy =
      typeof HTMLDialogElement !== "undefined" &&
      "closedBy" in HTMLDialogElement.prototype;

    const onDialogClick = (e: MouseEvent) => {
      if (e.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= e.clientY &&
        e.clientY <= rect.top + rect.height &&
        rect.left <= e.clientX &&
        e.clientX <= rect.left + rect.width;
      if (!inside) {
        requestClose();
      }
    };

    const desktopMq = window.matchMedia("(min-width: 1024px)");
    const onViewportChange = (e: MediaQueryListEvent) => {
      if (e.matches && dialog.open) {
        forceCloseDialogDom();
      }
    };

    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("close", onCloseEvent);
    if (!supportsClosedBy) {
      dialog.addEventListener("click", onDialogClick);
    }
    desktopMq.addEventListener("change", onViewportChange);

    return () => {
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("close", onCloseEvent);
      if (!supportsClosedBy) {
        dialog.removeEventListener("click", onDialogClick);
      }
      desktopMq.removeEventListener("change", onViewportChange);
      forceCloseDialogDom();
    };
  }, [requestClose, forceCloseDialogDom]);

  function onTouchStart(e: TouchEvent) {
    const target = e.target as HTMLElement;
    if (!target.closest("[data-menu-drag]")) return;
    const t = e.touches[0];
    if (!t) return;
    draggingRef.current = true;
    setDraggingUi(true);
    startYRef.current = t.clientY;
    startTRef.current = Date.now();
  }

  function onTouchMove(e: TouchEvent) {
    if (!draggingRef.current) return;
    const t = e.touches[0];
    if (!t) return;
    const dy = Math.max(0, t.clientY - startYRef.current);
    setDragY(dy);
  }

  function onTouchEnd(e: TouchEvent) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDraggingUi(false);
    const t = e.changedTouches[0];
    const dy = Math.max(0, (t?.clientY ?? startYRef.current) - startYRef.current);
    const dt = Math.max(1, Date.now() - startTRef.current);
    setDragY(0);
    if (dy > DISMISS_PX || dy / dt > DISMISS_VELOCITY) {
      requestClose();
    }
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    closeImmediately();
    await performClientLogout(
      "/api/auth/logout",
      resolveAuthDestination("/login")
    );
  }

  function openSearch() {
    closeImmediately();
    window.setTimeout(() => openCustomerCommandPalette(), 40);
  }

  const tile = (place: Place, index: number) => {
    const at = isAt(pathname, place);
    return (
      <Link
        key={place.href}
        href={place.href}
        onClick={closeImmediately}
        aria-current={at ? "page" : undefined}
        style={step(1 + index)}
        className={cn(
          "rise pressable flex min-h-28 flex-col justify-between rounded-card p-4",
          at ? "forest-card" : "bg-card text-ink"
        )}
      >
        <span className="flex items-start justify-between">
          <Glyph name={place.glyph} size={26} cut={at ? "var(--forest)" : "var(--card)"} />
          {place.badge && (
            <span className="rounded-md bg-well px-1.5 py-0.5 text-[11px] font-semibold text-ink/70">{place.badge}</span>
          )}
        </span>
        <span>
          <span className="block text-[15px] font-bold">{place.label}</span>
          <span className="block text-xs leading-snug text-ink/65">{place.note}</span>
        </span>
      </Link>
    );
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-label="Account and app menu"
      className="customer-menu-sheet lg:hidden"
    >
      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        className="flex max-h-[min(92dvh,780px)] flex-col overflow-hidden rounded-t-sheet bg-canvas shadow-lift"
        style={{
          transform: dragY ? `translate3d(0, ${dragY}px, 0)` : undefined,
          transition: draggingUi ? "none" : "transform 0.24s cubic-bezier(0.16, 1, 0.3, 1)",
          paddingBottom: "max(12px, env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div
          data-menu-drag
          className="shrink-0 cursor-grab touch-none select-none px-3 pb-2 pt-2.5 active:cursor-grabbing"
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" aria-hidden />
          <div className="flex items-center gap-3 pl-1">
            <span
              aria-hidden
              className="num grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-forest text-sm font-bold text-white"
            >
              {initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-bold leading-tight text-ink">{displayName}</span>
              <span className="num block truncate text-[13px] text-ink/65">
                {formattedPhone ? `${formattedPhone} · ${tierLabel}` : tierLabel}
              </span>
            </span>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close menu"
              className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-control bg-card text-ink"
            >
              <Icon name="x" size={18} />
            </button>
          </div>
        </div>

        {/* Plays again on every opening: a closed dialog is not rendered. */}
        <div className="no-scrollbar min-h-0 flex-1 space-y-gutter overflow-y-auto overscroll-contain px-3 pt-1 [--rise-step:30ms]">
          <nav aria-label="More" className="bento grid-cols-2">
            {[...MORE, PROFILE, HELP].map(tile)}
          </nav>

          <button
            type="button"
            onClick={openSearch}
            className="rise pressable flex h-14 w-full items-center gap-3 rounded-[18px] bg-card px-4 text-left text-sm font-semibold text-ink"
            style={step(5)}
          >
            <Icon name="search" />
            Search or jump to
          </button>

          <div className="rise rounded-[20px] bg-card p-1.5" style={step(6)}>
            <ThemePicker className="flex bg-transparent p-0" />
          </div>

          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="rise pressable flex h-13 w-full items-center justify-center gap-2 rounded-[18px] bg-danger-soft text-sm font-semibold text-danger disabled:opacity-50"
            style={step(6)}
          >
            <Icon name="logout" size={18} />
            <span>{signingOut ? "Signing out…" : "Sign out"}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
