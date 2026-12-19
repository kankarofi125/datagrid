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
import { openCustomerCommandPalette } from "@/components/layout/CustomerCommandPalette";
import { formatKycTierLabel, getUserInitials } from "@/components/layout/app-nav";
import { performClientLogout } from "@/lib/auth/client-logout";
import { cn } from "@/lib/cn";
import { resolveAuthDestination } from "@/lib/domains";
import { formatPhoneDisplay } from "@/lib/phone";

type MenuTile = {
  href: string;
  label: string;
  caption: string;
  icon: "analytics" | "schedules" | "referrals" | "agent";
  tone: string;
};

const BENTO_TILES: readonly MenuTile[] = [
  {
    href: "/analytics",
    label: "Analytics",
    caption: "Spend & insights",
    icon: "analytics",
    tone: "bg-emerald-50 text-[#0f6b43] ring-emerald-500/15",
  },
  {
    href: "/schedules",
    label: "Auto-Pay",
    caption: "Scheduled bills",
    icon: "schedules",
    tone: "bg-sky-50 text-sky-700 ring-sky-500/15",
  },
  {
    href: "/referrals",
    label: "Referrals",
    caption: "Earn rewards",
    icon: "referrals",
    tone: "bg-amber-50 text-amber-700 ring-amber-500/20",
  },
  {
    href: "/agent",
    label: "Agent & API",
    caption: "Coming soon",
    icon: "agent",
    tone: "bg-[#072d20]/[0.08] text-[#072d20] ring-[#072d20]/12",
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
  const displayName = name?.trim() || "DataGrid Member";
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
        className="flex max-h-[min(88dvh,700px)] flex-col overflow-hidden rounded-t-[28px] border-t border-white/85 bg-[#f5f4ef] shadow-[0_-24px_64px_-16px_rgba(4,24,16,0.45)]"
        style={{
          transform: dragY ? `translate3d(0, ${dragY}px, 0)` : undefined,
          transition: draggingUi
            ? "none"
            : "transform 0.24s cubic-bezier(0.16, 1, 0.3, 1)",
          paddingBottom: "max(16px, env(safe-area-inset-bottom, 0px))",
        }}
      >
        {/* Drag Handle + Brand Header */}
        <div
          data-menu-drag
          className="shrink-0 cursor-grab touch-none select-none px-4 pb-3 pt-2.5 active:cursor-grabbing"
        >
          <div
            className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink/18"
            aria-hidden
          />
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/dashboard"
              onClick={closeImmediately}
              className="flex min-w-0 items-center gap-2.5"
              aria-label="DataGrid home"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] border border-ink/[0.08] bg-white p-1 shadow-[0_2px_6px_-2px_rgba(6,28,20,0.12)]">
                <BrandLogo
                  variant="mark"
                  tone="default"
                  alt=""
                  className="w-full"
                />
              </span>
              <span className="truncate text-[16px] font-bold tracking-[-0.025em] text-ink">
                DataGrid
              </span>
              <span className="font-mono-num rounded-full border border-ink/[0.08] bg-white px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink/55">
                Menu
              </span>
            </Link>

            <button
              type="button"
              onClick={requestClose}
              aria-label="Close menu"
              className="pressable grid h-9 w-9 shrink-0 place-items-center rounded-full border border-ink/[0.09] bg-white text-ink/65 shadow-[0_1px_2px_rgba(6,28,20,0.05)] transition hover:border-ink/20 hover:text-ink"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden
              >
                <path
                  d="M4 4l8 8M12 4l-8 8"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Scrollable Menu Content */}
        <div className="no-scrollbar min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 pb-2 pt-0.5">
          {/* Compact Account Identity Card (no wallet balance card) */}
          <Link
            href="/settings"
            onClick={closeImmediately}
            className="pressable flex items-center justify-between gap-3 rounded-[20px] border border-ink/[0.07] bg-white p-3.5 shadow-[0_2px_10px_-6px_rgba(6,28,20,0.14)] transition hover:border-green/30"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="font-mono-num grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#104833] to-[#072d20] text-[13px] font-bold text-[#86efac] shadow-[0_6px_14px_-8px_rgba(7,45,32,0.75)]">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[14.5px] font-bold leading-tight tracking-[-0.015em] text-ink">
                  {displayName}
                </p>
                <p className="font-mono-num mt-0.5 truncate text-[11px] text-ink/52">
                  {formattedPhone || "Manage profile & security"}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <span className="rounded-full border border-green/20 bg-green/[0.08] px-2.5 py-1 text-[10px] font-semibold text-green">
                {tierLabel}
              </span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-ink/35"
                aria-hidden
              >
                <path d="m9 6 6 6-6 6" />
              </svg>
            </div>
          </Link>

          {/* 2x2 Modern Bento Quick-Access Hub */}
          <nav aria-label="App tools and features">
            <p className="font-mono-num mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-ink/45">
              Explore &amp; Tools
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {BENTO_TILES.map((tile) => {
                const active = isPathActive(tile.href);
                return (
                  <Link
                    key={tile.href}
                    href={tile.href}
                    onClick={closeImmediately}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "pressable group relative flex flex-col justify-between gap-3 rounded-[20px] border p-3.5 transition",
                      active
                        ? "border-green/35 bg-green/[0.06] shadow-[0_6px_18px_-12px_rgba(22,134,83,0.45)]"
                        : "border-ink/[0.07] bg-white shadow-[0_2px_10px_-6px_rgba(6,28,20,0.1)] hover:border-green/25"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={cn(
                          "grid h-10 w-10 place-items-center rounded-[13px] ring-1 ring-inset",
                          tile.tone
                        )}
                      >
                        <MenuTileIcon name={tile.icon} />
                      </span>
                      {active ? (
                        <span className="h-2 w-2 rounded-full bg-green" aria-hidden />
                      ) : (
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-ink/25 transition group-hover:text-ink/55"
                          aria-hidden
                        >
                          <path d="M7 17 17 7M9 7h8v8" />
                        </svg>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={cn(
                          "truncate text-[13.5px] font-bold leading-tight tracking-[-0.015em]",
                          active ? "text-green" : "text-ink"
                        )}
                      >
                        {tile.label}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-ink/50">
                        {tile.caption}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </nav>

          {/* Grouped Account & Preferences Card */}
          <div>
            <p className="font-mono-num mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-ink/45">
              Account &amp; Help
            </p>
            <div className="divide-y divide-ink/[0.06] overflow-hidden rounded-[20px] border border-ink/[0.07] bg-white shadow-[0_2px_10px_-6px_rgba(6,28,20,0.1)]">
              <Link
                href="/services?service=identity"
                onClick={closeImmediately}
                className="flex min-h-[52px] items-center gap-3 px-3.5 py-2.5 transition active:bg-green/[0.06]"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-[#0f6b43]">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <rect x="3" y="5" width="18" height="14" rx="2.5" />
                    <circle cx="8.5" cy="10.5" r="2" />
                    <path d="M5.5 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4" />
                    <path d="M14 9.5h4.5M14 13h3.5" />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-ink">
                    Identity Verification
                  </p>
                  <p className="truncate text-[11px] text-ink/48">
                    NIN slip, BVN, TIN &amp; CAC checks
                  </p>
                </div>
                <span className="rounded-full bg-green/12 px-2 py-0.5 text-[10px] font-semibold text-green">
                  New
                </span>
              </Link>

              <Link
                href="/settings"
                onClick={closeImmediately}
                aria-current={isPathActive("/settings") ? "page" : undefined}
                className={cn(
                  "flex min-h-[52px] items-center gap-3 px-3.5 py-2.5 transition active:bg-green/[0.06]",
                  isPathActive("/settings") && "bg-green/[0.05]"
                )}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f5f4ef] text-ink/75">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <path d="M12 3 4 7v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V7l-8-4Z" />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-ink">
                    Profile &amp; Security
                  </p>
                  <p className="truncate text-[11px] text-ink/48">
                    PIN, 2FA &amp; NIN verification
                  </p>
                </div>
                <RowChevron active={isPathActive("/settings")} />
              </Link>

              <button
                type="button"
                onClick={openSearch}
                className="flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition active:bg-green/[0.06]"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f5f4ef] text-ink/75">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    aria-hidden
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-ink">
                    Quick Search
                  </p>
                  <p className="truncate text-[11px] text-ink/48">
                    Jump to plans, receipts &amp; transfers
                  </p>
                </div>
                <RowChevron />
              </button>

              <Link
                href="/help"
                onClick={closeImmediately}
                aria-current={isPathActive("/help") ? "page" : undefined}
                className={cn(
                  "flex min-h-[52px] items-center gap-3 px-3.5 py-2.5 transition active:bg-green/[0.06]",
                  isPathActive("/help") && "bg-green/[0.05]"
                )}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f5f4ef] text-ink/75">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4" />
                    <circle cx="12" cy="17.5" r="0.6" fill="currentColor" />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-ink">
                    Help &amp; Support
                  </p>
                  <p className="truncate text-[11px] text-ink/48">
                    Tickets, disputes &amp; live desk
                  </p>
                </div>
                <RowChevron active={isPathActive("/help")} />
              </Link>
            </div>
          </div>
        </div>

        {/* Sign Out Footer */}
        <div className="shrink-0 px-4 pt-3">
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="pressable flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[16px] border border-danger/20 bg-danger/[0.06] text-[13px] font-semibold text-danger transition hover:bg-danger/[0.1] disabled:opacity-50"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="m16 17 5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            <span>{signingOut ? "Signing out…" : "Sign out"}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}

function RowChevron({ active = false }: { active?: boolean }) {
  if (active) {
    return (
      <span className="rounded-full bg-green/12 px-2 py-0.5 text-[10px] font-semibold text-green">
        Here
      </span>
    );
  }
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-ink/30"
      aria-hidden
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function MenuTileIcon({ name }: { name: MenuTile["icon"] }) {
  const props = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  switch (name) {
    case "analytics":
      return (
        <svg {...props}>
          <path d="M4 19h16" />
          <path d="M7 15v-4" />
          <path d="M12 15V7" />
          <path d="M17 15v-6" />
        </svg>
      );
    case "schedules":
      return (
        <svg {...props}>
          <path d="M21 12a9 9 0 1 1-2.6-6.4" />
          <path d="M21 3v6h-6" />
        </svg>
      );
    case "referrals":
      return (
        <svg {...props}>
          <path d="M20 12v8H4v-8" />
          <path d="M2 7h20v5H2z" />
          <path d="M12 20V7" />
          <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7Z" />
          <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7Z" />
        </svg>
      );
    case "agent":
      return (
        <svg {...props}>
          <path d="m8 9-4 3 4 3" />
          <path d="m16 9 4 3-4 3" />
          <path d="m13.5 6-3 12" />
        </svg>
      );
  }
}
