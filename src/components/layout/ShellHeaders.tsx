"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function FloatingMobileHeader({
  menu,
  eyebrow,
  detail,
  trailing,
  className,
}: {
  menu: ReactNode;
  eyebrow: ReactNode;
  detail?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "sticky top-2 z-30 mx-2.5 mt-2 rounded-[20px] border border-white/12 bg-green-deep/95 text-paper shadow-[0_1px_0_rgba(255,255,255,0.08)_inset,0_18px_38px_-20px_rgba(10,46,34,.85)] backdrop-blur-xl lg:hidden",
        className
      )}
    >
      <div className="mx-auto flex min-h-[58px] max-w-lg items-center justify-between gap-2.5 px-2.5 py-2 sm:px-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {menu}
          <div className="min-w-0">
            <div className="truncate font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-amber">
              {eyebrow}
            </div>
            {detail && (
              <div className="mt-0.5 truncate text-[13px] font-semibold leading-tight text-paper/92">
                {detail}
              </div>
            )}
          </div>
        </div>
        {trailing && (
          <div className="flex shrink-0 items-center gap-1.5">{trailing}</div>
        )}
      </div>
    </header>
  );
}

export function FloatingDesktopHeader({
  kicker,
  title,
  leading,
  trailing,
  className,
}: {
  kicker: ReactNode;
  title: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "sticky top-3 z-20 mx-5 mt-3 hidden rounded-2xl border border-white/75 bg-paper/88 shadow-[0_16px_42px_-28px_rgba(14,33,26,.38)] backdrop-blur-xl lg:block xl:mx-7",
        className
      )}
    >
      <div className="flex h-[58px] items-center justify-between gap-5 px-5 xl:px-7">
        <div className="flex min-w-0 items-center gap-3">
          {leading}
          <div className="min-w-0">
            <div className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/48">
              {kicker}
            </div>
            <div className="mt-0.5 truncate text-sm font-semibold text-ink/85">
              {title}
            </div>
          </div>
        </div>
        {trailing && <div className="flex shrink-0 items-center gap-3">{trailing}</div>}
      </div>
    </header>
  );
}

export function HeaderIconButton({
  label,
  expanded,
  onClick,
  children,
  className,
}: {
  label: string;
  expanded?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.08] text-paper transition hover:bg-white/[0.14] active:scale-95",
        className
      )}
    >
      {children}
    </button>
  );
}
