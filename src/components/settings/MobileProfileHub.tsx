"use client";

import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useDragControls,
  useReducedMotion,
} from "framer-motion";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

type PanelKey = "personal" | "banking" | "security" | "preferences" | "account";

type Panel = {
  key: PanelKey;
  eyebrow: string;
  title: string;
  summary: string;
  content: ReactNode;
};

function lockBodyScroll() {
  const scrollY = window.scrollY;
  const { body, documentElement } = document;
  const prev = {
    overflow: body.style.overflow,
    position: body.style.position,
    top: body.style.top,
    left: body.style.left,
    right: body.style.right,
    width: body.style.width,
    paddingRight: body.style.paddingRight,
  };
  const scrollbar = window.innerWidth - documentElement.clientWidth;
  body.style.overflow = "hidden";
  body.style.position = "fixed";
  body.style.top = `-${scrollY}px`;
  body.style.left = "0";
  body.style.right = "0";
  body.style.width = "100%";
  if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  return () => {
    body.style.overflow = prev.overflow;
    body.style.position = prev.position;
    body.style.top = prev.top;
    body.style.left = prev.left;
    body.style.right = prev.right;
    body.style.width = prev.width;
    body.style.paddingRight = prev.paddingRight;
    window.scrollTo(0, scrollY);
  };
}

export function MobileProfileHub({
  personal,
  banking,
  security,
  preferences,
  account,
}: {
  personal: ReactNode;
  banking: ReactNode;
  security: ReactNode;
  preferences: ReactNode;
  account: ReactNode;
}) {
  const reduced = useReducedMotion();
  const dragControls = useDragControls();
  const [activePanel, setActivePanel] = useState<PanelKey | null>(null);
  const dialogRef = useRef<HTMLElement>(null);
  /** Live viewport height (handles mobile URL bar + keyboard). */
  const [viewportH, setViewportH] = useState(0);

  const panels: Panel[] = [
    {
      key: "personal",
      eyebrow: "Identity",
      title: "Personal details",
      summary: "Name, email and receipts",
      content: personal,
    },
    {
      key: "banking",
      eyebrow: "Dedicated NUBAN",
      title: "Bank account & NIN",
      summary: "Permanent PalmPay account in your name",
      content: banking,
    },
    {
      key: "security",
      eyebrow: "Protection",
      title: "Security & verification",
      summary: "PIN, KYC and two-step security",
      content: security,
    },
    {
      key: "preferences",
      eyebrow: "Experience",
      title: "App preferences",
      summary: "Data usage and device controls",
      content: preferences,
    },
    {
      key: "account",
      eyebrow: "Account",
      title: "Account details",
      summary: "Referral, access and session",
      content: account,
    },
  ];

  const selected = panels.find((panel) => panel.key === activePanel);
  const close = useCallback(() => setActivePanel(null), []);

  // Track visual viewport so sheets stay above the keyboard / browser chrome.
  useEffect(() => {
    if (!activePanel) return;
    const vv = window.visualViewport;
    const update = () => {
      const h = vv?.height ?? window.innerHeight;
      setViewportH(Math.round(h));
    };
    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [activePanel]);

  useEffect(() => {
    if (!activePanel) return;
    const prev = document.activeElement as HTMLElement | null;
    const unlock = lockBodyScroll();
    const frame = requestAnimationFrame(() => dialogRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      unlock();
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [activePanel, close]);

  const sheetMaxH =
    viewportH > 0
      ? Math.min(viewportH - 8, Math.round(viewportH * 0.94))
      : undefined;

  const overlay =
    typeof document !== "undefined"
      ? createPortal(
        <AnimatePresence mode="wait">
          {selected ? (
            <motion.div
              key={`profile-sheet-${selected.key}`}
              className="fixed inset-x-0 top-0 z-[80] flex items-end justify-center"
              style={{
                // Prefer visual viewport height when keyboard is open
                height: viewportH > 0 ? viewportH : "100dvh",
              }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.18 }}
            >
              <button
                type="button"
                aria-label="Close"
                className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]"
                onClick={close}
              />
              <motion.section
                ref={dialogRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby="profile-panel-title"
                initial={reduced ? false : { y: "100%" }}
                animate={{ y: 0 }}
                exit={reduced ? { opacity: 0 } : { y: "100%" }}
                transition={{
                  type: "spring",
                  stiffness: 420,
                  damping: 38,
                  mass: 0.88,
                }}
                drag={reduced ? false : "y"}
                dragControls={dragControls}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.18 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 88 || info.velocity.y > 650) close();
                }}
                onClick={(event) => event.stopPropagation()}
                className="relative z-10 flex w-full max-w-md min-h-0 flex-col overflow-hidden rounded-t-[28px] border border-b-0 border-line bg-paper shadow-[0_-24px_70px_rgba(14,33,26,0.22)]"
                style={{
                  maxHeight: sheetMaxH
                    ? `${sheetMaxH}px`
                    : "min(94dvh, calc(100dvh - 8px))",
                  paddingBottom: "env(safe-area-inset-bottom, 0px)",
                }}
              >
                <header className="shrink-0 border-b border-line bg-paper/96 px-3.5 pb-3 pt-2 backdrop-blur-xl">
                  <button
                    type="button"
                    aria-label="Drag down to close"
                    onPointerDown={(event) => dragControls.start(event)}
                    className="mx-auto block w-full cursor-grab touch-none pb-2 pt-1 active:cursor-grabbing"
                  >
                    <span className="mx-auto block h-1.5 w-11 rounded-full bg-ink/18" />
                  </button>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-green">
                        {selected.eyebrow}
                      </p>
                      <h2
                        id="profile-panel-title"
                        className="truncate text-base font-semibold text-ink"
                      >
                        {selected.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={close}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink/[0.06] text-ink/65 active:bg-ink/12"
                      aria-label="Close profile settings"
                    >
                      <CloseIcon />
                    </button>
                  </div>
                </header>

                <div
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-6 pt-3 [-webkit-overflow-scrolling:touch]"
                  style={{ touchAction: "pan-y" }}
                >
                  <div className="profile-sheet-content space-y-3 [&_.surface]:shadow-none">
                    {selected.content}
                  </div>
                </div>
              </motion.section>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )
      : null;

  return (
    <>
      <motion.section
        data-motion-owned
        initial={false}
        animate={
          reduced
            ? { opacity: 1, y: 0 }
            : { opacity: [0.88, 1], y: [14, 0] }
        }
        transition={{
          duration: reduced ? 0 : 0.42,
          delay: reduced ? 0 : 0.16,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="surface overflow-hidden"
      >
        <div className="border-b border-line px-4 py-3">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green">
            Manage account
          </p>
          <h2 className="mt-0.5 text-sm font-semibold text-ink">
            Settings, without the clutter
          </h2>
        </div>

        <div className="divide-y divide-line">
          {panels.map((panel) => (
            <motion.button
              key={panel.key}
              type="button"
              onClick={() => setActivePanel(panel.key)}
              whileTap={reduced ? undefined : { scale: 0.985 }}
              className="flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3 text-left transition active:bg-paper"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green/10 text-green">
                <PanelIcon panelKey={panel.key} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">
                  {panel.title}
                </span>
                <span className="mt-0.5 block truncate text-xs text-ink/55">
                  {panel.summary}
                </span>
              </span>
              <ChevronIcon />
            </motion.button>
          ))}
        </div>
      </motion.section>

      <section className="mt-4" data-motion-static>
        <div className="mb-2 flex items-center justify-between px-0.5">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/55">
            Quick access
          </p>
          <Link
            href="/support"
            className="inline-flex min-h-8 items-center text-xs font-semibold text-green"
          >
            Get help →
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <CompactLink href="/analytics" label="Analytics" detail="Insights" />
          <CompactLink href="/history" label="Receipts" detail="Orders" />
          <CompactLink href="/referrals" label="Referrals" detail="Rewards" />
        </div>
      </section>

      {overlay}
    </>
  );
}

function PanelIcon({ panelKey }: { panelKey: PanelKey }) {
  switch (panelKey) {
    case "personal":
      return (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 19.5c1.5-3.2 4-4.7 7-4.7s5.5 1.5 7 4.7" strokeLinecap="round" />
        </svg>
      );
    case "banking":
      return (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M2 18h20M12 3 3 8h18l-9-5Z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "security":
      return (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M12 3 5 6v5.5c0 4.6 3 8.4 7 9.5 4-1.1 7-4.9 7-9.5V6l-7-3Z" strokeLinejoin="round" />
          <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "preferences":
      return (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M4 7h10M18 7h2M4 17h4M12 17h8" strokeLinecap="round" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="10" cy="17" r="2" />
        </svg>
      );
    case "account":
      return (
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <rect x="4" y="5" width="16" height="14" rx="2.5" />
          <path d="M8 10h8M8 14h5" strokeLinecap="round" />
        </svg>
      );
  }
}

function CompactLink({
  href,
  label,
  detail,
}: {
  href: string;
  label: string;
  detail: string;
}) {
  return (
    <Link
      href={href}
      className="surface pressable flex min-h-[60px] min-w-0 flex-col justify-center px-3 py-2.5 transition-colors active:bg-green/5"
    >
      <span className="truncate text-xs font-semibold text-ink">{label}</span>
      <span className="mt-0.5 font-mono-num text-[10px] uppercase tracking-wide text-ink/50">
        {detail}
      </span>
    </Link>
  );
}

function ChevronIcon() {
  return (
    <svg
      className="h-4 w-4 shrink-0 text-ink/42"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
    >
      <path d="m9 18 6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
    >
      <path d="m7 7 10 10M17 7 7 17" strokeLinecap="round" />
    </svg>
  );
}
