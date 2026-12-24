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
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ThemePicker } from "@/components/theme/ThemeControls";
import { Icon, type IconName } from "@/components/ui/Icon";
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import { formatKycTierLabel, getUserInitials } from "@/components/layout/app-nav";
import { performClientLogout } from "@/lib/auth/client-logout";
import { cn } from "@/lib/cn";
import { resolveAuthDestination } from "@/lib/domains";
import { formatPhoneDisplay } from "@/lib/phone";
import { step } from "@/components/layout/motion";

type MenuRowItem = {
  href: string;
  label: string;
  caption: string;
  icon: IconName;
  badge?: string;
};

const TOOL_ROWS: readonly MenuRowItem[] = [
  { href: "/analytics", label: "Analytics", caption: "Spend and insights", icon: "chart" },
  { href: "/schedules", label: "Auto-pay", caption: "Scheduled bills", icon: "repeat" },
  { href: "/referrals", label: "Referrals", caption: "Earn rewards", icon: "gift" },
  { href: "/agent", label: "Agent & API", caption: "Reseller tools", icon: "code", badge: "Soon" },
  {
    href: "/services?service=identity",
    label: "Identity verification",
    caption: "NIN slip, BVN, TIN & CAC checks",
    icon: "id-card",
    badge: "New",
  },
];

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
  id,
  open,
  onClose,
  phone,
  name,
  kycTier,
}: {
  id?: string;
  open: boolean;
  onClose: () => void;
  phone?: string;
  name?: string;
  kycTier?: string;
}) {
  const pathname = usePathname();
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

  const isPathActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <dialog
      id={id}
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
          transition: draggingUi
            ? "none"
            : "transform 0.24s cubic-bezier(0.16, 1, 0.3, 1)",
          paddingBottom: "max(16px, env(safe-area-inset-bottom, 0px))",
        }}
      >
        {/* Drag handle and header */}
        <div
          data-menu-drag
          className="shrink-0 cursor-grab touch-none select-none px-4 pb-2 pt-2.5 active:cursor-grabbing"
        >
          <div
            className="mx-auto mb-2 h-1 w-10 rounded-full bg-line-strong"
            aria-hidden
          />
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/dashboard"
              onClick={closeImmediately}
              className="flex min-h-11 min-w-0 items-center"
              aria-label="DataGrid home"
            >
              <BrandLogo variant="lockup" />
            </Link>

            <button
              type="button"
              onClick={requestClose}
              aria-label="Close menu"
              className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-card text-ink"
            >
              <Icon name="x" size={18} />
            </button>
          </div>
        </div>

        {/* Plays again on every opening: a closed dialog is not rendered. */}
        <div className="no-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pb-2 pt-1 [--rise-step:30ms]">
          <Link
            href="/settings"
            onClick={closeImmediately}
            className="surface pressable rise flex items-center gap-3 p-4"
          >
            <span className="num grid h-12 w-12 shrink-0 place-items-center rounded-full bg-navy text-sm font-bold text-white">
              {initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold leading-tight text-ink">
                {displayName}
              </span>
              <span className="num mt-1 block truncate text-xs text-ink/60">
                {formattedPhone || "Manage profile and security"}
              </span>
              <span className="block truncate text-xs text-ink/60">{tierLabel}</span>
            </span>
            <Icon name="chevron-right" size={18} className="text-ink/60" />
          </Link>

          <nav aria-label="App tools and features" className="surface overflow-hidden">
            {TOOL_ROWS.map((row, index) => {
              const active = !row.href.includes("?") && isPathActive(row.href);
              return (
                <Link
                  key={row.href}
                  href={row.href}
                  onClick={closeImmediately}
                  aria-current={active ? "page" : undefined}
                  style={step(1 + index)}
                  className={cn("list-row rise min-h-14 py-2", active && "bg-brand-soft")}
                >
                  <MenuRowBody {...row} active={active} />
                </Link>
              );
            })}
          </nav>

          <div className="surface rise overflow-hidden" style={step(6)}>
            <Link
              href="/settings"
              onClick={closeImmediately}
              aria-current={isPathActive("/settings") ? "page" : undefined}
              className={cn("list-row min-h-14 py-2", isPathActive("/settings") && "bg-brand-soft")}
            >
              <MenuRowBody
                icon="shield"
                label="Profile & security"
                caption="PIN, 2FA and NIN verification"
                active={isPathActive("/settings")}
              />
            </Link>

            <button type="button" onClick={openSearch} className="list-row min-h-14 w-full py-2 text-left">
              <MenuRowBody
                icon="search"
                label="Quick search"
                caption="Jump to plans, receipts and transfers"
              />
            </button>

            <Link
              href="/help"
              onClick={closeImmediately}
              aria-current={isPathActive("/help") ? "page" : undefined}
              className={cn("list-row min-h-14 py-2", isPathActive("/help") && "bg-brand-soft")}
            >
              <MenuRowBody
                icon="help"
                label="Help & support"
                caption="Tickets, disputes and WhatsApp"
                active={isPathActive("/help")}
              />
            </Link>
          </div>

          <div className="surface rise p-2" style={step(7)}>
            <ThemePicker className="flex" />
          </div>
        </div>

        <div className="shrink-0 px-4 pt-2">
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-control border border-danger/45 bg-card text-sm font-semibold text-danger disabled:opacity-50"
          >
            <Icon name="logout" size={18} />
            <span>{signingOut ? "Signing out…" : "Sign out"}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}

function MenuRowBody({
  icon,
  label,
  caption,
  badge,
  active = false,
}: {
  icon: IconName;
  label: string;
  caption: string;
  badge?: string;
  active?: boolean;
}) {
  return (
    <>
      <span className={active ? "icon-tile-brand bg-card" : "icon-tile"}>
        <Icon name={icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block truncate text-sm font-semibold",
            active ? "text-brand-hover" : "text-ink"
          )}
        >
          {label}
        </span>
        <span className="block truncate text-xs text-ink/60">{caption}</span>
      </span>
      {badge && (
        <span className="shrink-0 rounded-full bg-well px-2 py-0.5 text-[11px] font-medium text-ink/60">
          {badge}
        </span>
      )}
      <Icon name="chevron-right" size={18} className="text-ink/40" />
    </>
  );
}
