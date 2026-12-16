"use client";

import { cn } from "@/lib/cn";
import { Spinner } from "@/components/ui/Spinner";
import Link, { type LinkProps } from "next/link";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
} from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "amber";

const variants: Record<Variant, string> = {
  primary:
    "bg-green text-white hover:bg-[#127347] shadow-[0_1px_0_rgba(255,255,255,.18)_inset,0_10px_24px_-12px_rgba(22,134,83,.72)] hover:shadow-[0_1px_0_rgba(255,255,255,.22)_inset,0_14px_28px_-10px_rgba(22,134,83,.75)]",
  secondary:
    "bg-green-deep text-paper hover:bg-[#113c2c] border border-white/12 shadow-[0_10px_22px_-14px_rgba(10,46,34,.85)]",
  ghost:
    "bg-white/80 text-ink border border-line hover:bg-white hover:border-ink/25 shadow-[0_1px_2px_rgba(14,33,26,.04)]",
  danger:
    "bg-danger text-white hover:bg-[#d43d42] shadow-[0_10px_22px_-12px_rgba(229,72,77,.7)]",
  amber:
    "bg-amber text-[#241602] hover:bg-[#eab034] shadow-[0_1px_0_rgba(255,255,255,.35)_inset,0_10px_24px_-12px_rgba(242,166,61,.85)] hover:shadow-[0_14px_28px_-10px_rgba(242,166,61,.9)]",
};

type Size = "xs" | "sm" | "md" | "lg";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  /** Shows a spinner, locks the button, and sets aria-busy. */
  loading?: boolean;
};

type LinkButtonProps = LinkProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> & {
    variant?: Variant;
    size?: Size;
    fullWidth?: boolean;
  };

function buttonClassName({
  className,
  variant,
  size,
  fullWidth,
}: {
  className?: string;
  variant: Variant;
  size: Size;
  fullWidth?: boolean;
}) {
  return cn(
    "pressable inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition-[transform,box-shadow,background-color] duration-150 disabled:pointer-events-none disabled:opacity-50",
    size === "xs" && "h-8 rounded-lg px-2.5 text-xs",
    size === "sm" && "h-9 rounded-lg px-3 text-xs sm:text-sm",
    size === "md" && "h-11 rounded-xl px-4 text-sm sm:text-[15px]",
    size === "lg" && "h-12 rounded-xl px-4 text-[15px] sm:px-5 sm:text-base",
    fullWidth && "w-full",
    variants[variant],
    className
  );
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  fullWidth,
  type = "button",
  loading = false,
  disabled,
  children,
  ...props
}: Props) {
  return (
    <button
      type={type}
      className={buttonClassName({ className, variant, size, fullWidth })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && (
        <Spinner
          className={size === "xs" || size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"}
        />
      )}
      {children}
    </button>
  );
}

export function ButtonLink({
  className,
  variant = "primary",
  size = "md",
  fullWidth,
  children,
  ...props
}: LinkButtonProps) {
  return (
    <Link
      className={buttonClassName({ className, variant, size, fullWidth })}
      {...props}
    >
      {children}
    </Link>
  );
}
