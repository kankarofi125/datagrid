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
import { Icon } from "@/components/ui/Icon";
import { step } from "@/components/layout/motion";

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
          "pressable relative flex shrink-0 items-center justify-center transition",
          tone === "glass" || tone === "inverse"
            ? "h-11 w-11 rounded-full border border-white/20 bg-white/8 text-white hover:bg-white/16"
            : tone === "floating"
              ? "h-11 w-11 rounded-control bg-card text-ink hover:bg-well-2"
              : "h-11 w-11 rounded-control bg-card text-ink hover:bg-well-2"
        )}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Icon name="bell" />
        {unread > 0 && (
          <span className={cn(
            "pop num absolute flex h-[18px] min-w-[18px] items-center justify-center rounded-md bg-brand px-1 text-[11px] font-bold leading-none text-on-brand ring-2 ring-card",
            // "9+" is wider: it moves outwards, so the bell stays in sight.
            tone !== "floating" ? "-right-0.5 -top-0.5" : unread > 9 ? "-right-[3px] -top-px" : "right-1 top-1"
          )}>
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
            className="fixed right-2.5 top-[calc(max(10px,env(safe-area-inset-top,10px))+56px)] z-[80] w-[min(calc(100vw-20px),340px)] overflow-hidden rounded-card border border-(--float-line) bg-card text-left shadow-lift sm:absolute sm:right-0 sm:top-[calc(100%+10px)] sm:w-[370px]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line py-2 pl-4 pr-2 sm:gap-3">
              <div>
                <p className="text-[15px] font-semibold text-ink">Notifications</p>
                <p className="text-xs text-ink/60">
                  {unread > 0 ? `${unread} unread` : "All caught up"}
                </p>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                {unread > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAll()}
                    className="min-h-11 rounded-control px-2.5 text-xs font-semibold text-brand hover:bg-brand-soft"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-11 w-11 items-center justify-center rounded-control text-ink/60 hover:bg-well hover:text-ink"
                  aria-label="Close notifications"
                >
                  <Icon name="x" size={18} />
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
                  <p className="text-sm font-medium text-ink/72">Alerts could not be loaded.</p>
                  <button
                    type="button"
                    onClick={() => void reload(true)}
                    className="mt-2 min-h-11 px-3 text-[13px] font-semibold text-brand"
                  >
                    Try again
                  </button>
                </li>
              ) : items.length === 0 ? (
                <li className="rise px-3 py-7 text-center text-[13px] text-ink/60 [--i:1] sm:px-4 sm:py-10 sm:text-sm">
                  You&apos;re all caught up.
                </li>
              ) : (
                <AnimatePresence initial={false}>
                  {items.map((note, index) => (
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
                        "touch-pan-y cursor-grab border-b border-line bg-card px-4 py-3 last:border-b-0 active:cursor-grabbing",
                        note.status === "UNREAD" && "bg-well"
                      )}
                    >
                      {/* Inside the swipeable row, so it never fights the drag. */}
                      <div className="rise flex items-start gap-2.5" style={step(1 + index)}>
                        <span
                          className={cn(
                            "mt-1.5 h-2 w-2 shrink-0 rounded-[3px]",
                            note.status === "UNREAD" ? "bg-brand" : "bg-line-strong"
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold leading-snug text-ink">
                            {note.title}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink/72">{note.body}</p>
                          <p className="num mt-1 text-[11px] text-ink/60">
                            {formatNigeriaDateTime(note.createdAt)}
                          </p>
                        </div>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              )}
            </ul>

            <div className="flex items-center justify-between border-t border-line px-4">
              <span className="hidden text-[11px] text-ink/60 sm:inline">Swipe an alert to dismiss</span>
              <Link
                href={historyHref}
                className="ml-auto inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold text-brand"
                onClick={() => setOpen(false)}
              >
                View history
                <Icon name="arrow-right" size={14} />
              </Link>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
