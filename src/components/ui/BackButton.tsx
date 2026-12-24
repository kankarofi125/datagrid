"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { canSafelyGoBackInApp } from "@/lib/navigation-history";
import { Icon } from "@/components/ui/Icon";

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

  const arrow = <Icon name="arrow-left" size={variant === "inline" ? 16 : 18} />;

  if (variant === "floating") {
    return (
      <button
        type="button"
        onClick={handleBack}
        data-haptic="navigation"
        aria-label={ariaLabel || `Go back (${label})`}
        className={cn(
          "pressable pointer-events-auto inline-flex h-11 min-w-0 items-center rounded-full border border-line bg-card text-ink shadow-soft hover:text-brand",
          condensed
            ? "w-11 justify-center p-0"
            : "max-w-[48vw] gap-1.5 pl-3 pr-4",
          className
        )}
      >
        {arrow}
        {!condensed && (
          <span className="truncate text-sm font-semibold">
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
          "pressable inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-hover lg:min-h-9",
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
        "pressable inline-flex h-11 items-center gap-1.5 rounded-control border border-line-strong bg-card px-3.5 text-[13px] font-semibold text-ink hover:border-navy/40 hover:bg-well lg:h-9",
        className
      )}
    >
      {arrow}
      <span>{label}</span>
    </button>
  );
}
