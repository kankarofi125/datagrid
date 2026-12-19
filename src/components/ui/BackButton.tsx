"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { canSafelyGoBackInApp } from "@/lib/navigation-history";

export function BackButton({
  fallbackHref = "/dashboard",
  label = "Back",
  ariaLabel,
  variant = "pill",
  condensed = false,
  className,
}: {
  fallbackHref?: string;
  label?: string;
  ariaLabel?: string;
  variant?: "floating" | "pill" | "inline";
  condensed?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const fallbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current != null) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
    };
  }, []);

  function handleBack() {
    if (fallbackTimerRef.current != null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }

    // Belt-and-suspenders: ensure no lingering mobile nav drawer blocks navigation.
    if (typeof document !== "undefined") {
      document
        .querySelectorAll<HTMLDialogElement>(
          "dialog.customer-menu-sheet[open], dialog.admin-drawer[open]"
        )
        .forEach((dlg) => {
          dlg.removeAttribute("data-closing");
          dlg.close();
        });
    }

    if (canSafelyGoBackInApp()) {
      const beforeHref = window.location.href;
      const clearFallback = () => {
        if (fallbackTimerRef.current != null) {
          window.clearTimeout(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        window.removeEventListener("popstate", clearFallback);
      };
      window.addEventListener("popstate", clearFallback, { once: true });
      router.back();
      fallbackTimerRef.current = window.setTimeout(() => {
        window.removeEventListener("popstate", clearFallback);
        fallbackTimerRef.current = null;
        if (window.location.href === beforeHref) {
          router.push(fallbackHref);
        }
      }, 450);
      return;
    }
    router.push(fallbackHref);
  }

  const arrow = (
    <svg
      width={variant === "inline" ? 15 : 16}
      height={variant === "inline" ? 15 : 16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
      aria-hidden
    >
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );

  if (variant === "floating") {
    return (
      <button
        type="button"
        onClick={handleBack}
        data-haptic="navigation"
        aria-label={ariaLabel || `Go back (${label})`}
        className={cn(
          "pressable pointer-events-auto inline-flex h-10 min-w-0 items-center rounded-full text-ink transition-[padding,box-shadow,background-color,color] duration-250 ease-out hover:text-green active:scale-95",
          condensed
            ? "w-10 justify-center p-0"
            : "max-w-[48vw] gap-1.5 pl-2.5 pr-3.5",
          className
        )}
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#f4f3ee] text-ink/80">
          {arrow}
        </span>
        {!condensed && (
          <span className="truncate text-[13.5px] font-bold tracking-[-0.02em] text-ink">
            {label}
          </span>
        )}
      </button>
    );
  }

  if (variant === "inline") {
    return (
      <button
        type="button"
        onClick={handleBack}
        data-haptic="navigation"
        aria-label={ariaLabel || label}
        className={cn(
          "pressable inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-green transition hover:text-[#0b4a33]",
          className
        )}
      >
        {arrow}
        <span>{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      data-haptic="navigation"
      aria-label={ariaLabel || label}
      className={cn(
        "pressable inline-flex h-9 items-center gap-1.5 rounded-xl border border-ink/[0.1] bg-[#f5f4ef] px-3 text-xs font-semibold text-ink/80 transition hover:border-green/35 hover:bg-white hover:text-green",
        className
      )}
    >
      {arrow}
      <span>{label}</span>
    </button>
  );
}
