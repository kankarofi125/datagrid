"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { cn } from "@/lib/cn";
import {
  useNotifications,
  type NotificationNote,
} from "@/components/layout/NotificationsProvider";
import { Skeleton } from "@/components/ui/Skeleton";

export function NotificationBell({
  className,
  tone = "default",
  historyHref = "/history",
  onOpenChange,
}: {
  className?: string;
  tone?: "default" | "inverse" | "glass" | "floating";
  historyHref?: string;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { unread, items, loading, error, reload, markAll, dismissNote } =
    useNotifications();

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  function handleSwipe(note: NotificationNote, info: PanInfo) {
    if (Math.abs(info.offset.x) > 72 || Math.abs(info.velocity.x) > 650) {
      void dismissNote(note);
    }
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => {
          setOpen((current) => !current);
          if (!open) void reload();
        }}
        className={cn(
          "relative flex items-center justify-center transition active:scale-95",
          tone === "glass"
            ? "floating-glass-pill-hero h-10 w-10 rounded-full text-white hover:bg-white/20"
            : tone === "floating"
              ? "floating-glass-pill h-10 w-10 rounded-full text-ink hover:text-green"
              : tone === "inverse"
                ? "h-10 w-10 rounded-xl border border-white/15 bg-white/[0.08] text-paper hover:bg-white/[0.14]"
                : "h-9 w-9 rounded-xl border border-ink/[0.09] bg-white text-ink hover:border-ink/20"
        )}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M6 9a6 6 0 1 1 12 0c0 3.5 1.5 5 2 6H4c.5-1 2-2.5 2-6Z"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path d="M10 19a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.6" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber px-1 font-mono-num text-[9px] font-bold text-ink">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.section
            role="dialog"
            aria-label="Notifications"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.985 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed right-2.5 top-[calc(max(10px,env(safe-area-inset-top,10px))+56px)] z-[80] w-[min(calc(100vw-20px),340px)] overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_24px_60px_rgba(7,31,23,.26)] sm:absolute sm:right-0 sm:top-[calc(100%+10px)] sm:w-[370px] sm:rounded-[18px]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line bg-white px-3.5 py-3 sm:gap-3 sm:px-4">
              <div>
                <p className="text-sm font-semibold text-ink">Notifications</p>
                <p className="mt-0.5 font-mono-num text-[10px] uppercase tracking-wider text-ink/50">
                  {unread > 0 ? `${unread} unread` : "All caught up"}
                </p>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                {unread > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAll()}
                    className="min-h-9 rounded-lg px-2 text-[11px] font-semibold text-green hover:bg-green/[0.06]"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.05] text-lg text-ink/60 hover:bg-ink/[0.1]"
                  aria-label="Close notifications"
                >
                  ×
                </button>
              </div>
            </div>

            <ul className="max-h-[min(46vh,320px)] overflow-x-hidden overflow-y-auto overscroll-contain sm:max-h-[min(60vh,440px)]">
              {loading ? (
                <li className="space-y-2.5 p-3 sm:space-y-3 sm:p-4">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="space-y-2 border-b border-line pb-2.5 last:border-0 sm:pb-3">
                      <Skeleton className="h-3 w-2/5" />
                      <Skeleton className="h-2.5 w-full" />
                    </div>
                  ))}
                </li>
              ) : error && items.length === 0 ? (
                <li className="px-3 py-7 text-center sm:px-4 sm:py-10">
                  <p className="text-sm font-medium text-ink/65">Alerts could not be loaded.</p>
                  <button
                    type="button"
                    onClick={() => void reload(true)}
                    className="mt-3 text-xs font-semibold text-green"
                  >
                    Try again
                  </button>
                </li>
              ) : items.length === 0 ? (
                <li className="px-3 py-7 text-center text-[13px] text-ink/50 sm:px-4 sm:py-10 sm:text-sm">
                  You&apos;re all caught up.
                </li>
              ) : (
                <AnimatePresence initial={false}>
                  {items.map((note) => (
                    <motion.li
                      layout
                      key={note.id}
                      drag="x"
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.72}
                      onDragEnd={(_, info) => handleSwipe(note, info)}
                      exit={{ opacity: 0, x: 120, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className={cn(
                        "touch-pan-y cursor-grab border-b border-line bg-paper px-3 py-2.5 active:cursor-grabbing sm:px-4 sm:py-3",
                        note.status === "UNREAD" && "bg-green/[0.045]"
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={cn(
                            "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                            note.status === "UNREAD" ? "bg-green" : "bg-ink/15"
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold leading-snug text-ink sm:text-[13px]">
                            {note.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-ink/55 sm:mt-1 sm:text-xs">{note.body}</p>
                          <p className="mt-1.5 font-mono-num text-[10px] text-ink/45">
                            {formatNigeriaDateTime(note.createdAt)}
                          </p>
                        </div>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              )}
            </ul>

            <div className="flex items-center justify-between border-t border-line bg-white px-3 py-2 sm:px-4 sm:py-2.5">
              <span className="hidden text-[9px] text-ink/35 sm:inline">Swipe an alert to dismiss</span>
              <Link
                href={historyHref}
                className="ml-auto text-[11px] font-semibold text-green sm:text-xs"
                onClick={() => setOpen(false)}
              >
                View history →
              </Link>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
