"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import { resolveMarketingDestination } from "@/lib/domains";

type Props = {
  title: string;
  description: string;
  brandKicker?: string;
  brandTitle?: ReactNode;
  brandBody?: string;
  /** Optional bullets under brand body (desktop left panel). */
  brandPoints?: string[];
  rail?: ReactNode;
  children: ReactNode;
  footerNote?: ReactNode;
};

/**
 * Shared mobile + desktop auth chrome (login / signup).
 */
export function AuthShell({
  title,
  description,
  brandKicker = "ACCESS CONTROL",
  brandTitle = (
    <>
      ENTER
      <br />
      THE GRID.
    </>
  ),
  brandBody = "Verified lines. Secure PINs. Optional email two-factor when you want an extra layer.",
  brandPoints,
  rail,
  children,
  footerNote,
}: Props) {
  const [homeHref, setHomeHref] = useState("/");
  useEffect(() => {
    const resolved = resolveMarketingDestination("/");
    if (resolved !== "/") {
      const frame = requestAnimationFrame(() => setHomeHref(resolved));
      return () => cancelAnimationFrame(frame);
    }
  }, []);

  return (
    <>
      {/* —— Mobile —— */}
      <div className="relative mx-auto flex min-h-[calc(100dvh-2.75rem)] w-full max-w-lg flex-col lg:hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_at_top,rgba(22,134,83,0.11),transparent_70%)]"
          aria-hidden
        />

        <div className="relative flex flex-1 flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 sm:px-5">
          <header className="flex items-center justify-between gap-3">
            <a
              href={homeHref}
              className="inline-flex min-h-11 items-center gap-2"
              aria-label="DataGrid home"
            >
              <BrandLogo priority className="w-[3rem]" />
              <span className="font-display text-lg tracking-tight text-ink">
                DataGrid
              </span>
            </a>
            <a
              href={homeHref}
              className="inline-flex min-h-10 items-center rounded-xl border border-line bg-white/75 px-3 font-mono-num text-[11px] font-semibold text-ink/65"
            >
              ← Home
            </a>
          </header>

          <div className="mt-5">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
              {brandKicker}
            </p>
            <h1 className="font-display mt-1.5 text-[clamp(1.85rem,7.5vw,2.35rem)] leading-[0.95] tracking-tight text-ink">
              {title}
            </h1>
            <p className="mt-2 max-w-[22rem] text-[14px] leading-relaxed text-ink/62">
              {description}
            </p>
          </div>

          {rail ? <div className="mt-4">{rail}</div> : null}

          <div
            className={cn(
              "mt-4 rounded-[22px] border border-line bg-white p-4 shadow-[0_18px_48px_-28px_rgba(14,33,26,0.35)] sm:p-5",
              "ring-1 ring-black/[0.02]"
            )}
          >
            {children}
          </div>

          {footerNote ? (
            <div className="mt-auto px-1 pt-5">{footerNote}</div>
          ) : null}
        </div>
      </div>

      {/* —— Desktop —— */}
      <div className="hidden min-h-[calc(100dvh-2.75rem)] w-full lg:grid lg:grid-cols-12">
        <aside className="wallet-card relative flex flex-col justify-between overflow-hidden p-12 text-paper lg:col-span-5 xl:p-16">
          <div
            className="pointer-events-none absolute -right-28 -top-28 h-80 w-80 rounded-full border border-white/[0.07]"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full border border-amber/20"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -left-16 bottom-16 h-60 w-60 rounded-full bg-green/20 blur-3xl"
            aria-hidden
          />

          <a
            href={homeHref}
            className="relative inline-flex items-center gap-3"
            aria-label="DataGrid home"
          >
            <BrandLogo
              priority
              tone="inverse"
              className="w-12 drop-shadow-[0_8px_24px_rgba(0,0,0,0.22)]"
            />
            <div>
              <span className="font-display block text-xl leading-none tracking-tight text-paper">
                DataGrid
              </span>
              <span className="mt-1 block font-mono-num text-[9px] uppercase tracking-[0.18em] text-amber">
                Nigeria VTU Grid
              </span>
            </div>
          </a>

          <div className="relative my-auto max-w-md py-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1 font-mono-num text-[10px] font-semibold uppercase tracking-[0.18em] text-amber">
              <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-amber" />
              {brandKicker}
            </span>
            <h1 className="font-display mt-5 text-[3.5rem] leading-[0.91] xl:text-[4.15rem]">
              {brandTitle}
            </h1>
            <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-paper/75">
              {brandBody}
            </p>
            {brandPoints && brandPoints.length > 0 ? (
              <ul className="mt-7 space-y-3">
                {brandPoints.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2.5 text-[13px] leading-snug text-paper/85"
                  >
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber/20 text-amber"
                      aria-hidden
                    >
                      <svg className="h-3 w-3" viewBox="0 0 12 12" fill="none">
                        <path
                          d="M2.5 6.2 5 8.7 9.5 3.5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="relative flex items-center justify-between border-t border-white/10 pt-4 font-mono-num text-[10px] tracking-[0.14em] text-paper/55">
            <span>DATAGRID · NIGERIA</span>
            <span className="flex items-center gap-1.5 text-paper/75">
              <span className="h-1.5 w-1.5 rounded-full bg-[#58d68d]" />
              TLS ENCRYPTED
            </span>
          </div>
        </aside>

        <div className="relative flex flex-col justify-between bg-[radial-gradient(circle_at_88%_12%,rgba(242,166,61,.1),transparent_34%),linear-gradient(180deg,#f9f7f2_0%,#f1ede3_100%)] px-10 py-8 lg:col-span-7 xl:px-16">
          <div className="flex items-center justify-end">
            <a
              href={homeHref}
              className="inline-flex min-h-9 items-center rounded-xl border border-line bg-white/85 px-3.5 font-mono-num text-[11px] font-semibold text-ink/65 shadow-sm transition hover:border-green/35 hover:text-green"
            >
              ← Back to DataGrid
            </a>
          </div>

          <div className="mx-auto my-auto w-full max-w-[430px] py-6">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
              {brandKicker}
            </p>
            <h2 className="font-display mt-1.5 text-[2.25rem] leading-none tracking-tight text-ink xl:text-[2.6rem]">
              {title}
            </h2>
            <p className="mt-2.5 text-[15px] leading-relaxed text-ink/62">
              {description}
            </p>
            {rail ? <div className="mt-6">{rail}</div> : null}
            <div
              className={cn(
                "mt-5 rounded-[24px] border border-line bg-white p-6 shadow-[0_26px_64px_-36px_rgba(14,33,26,0.36)] sm:p-7",
                "ring-1 ring-black/[0.02]"
              )}
            >
              {children}
            </div>
            {footerNote ? <div className="mt-5">{footerNote}</div> : null}
          </div>

          <div className="h-4" aria-hidden />
        </div>
      </div>
    </>
  );
}

export function AuthLegalFooter({ className }: { className?: string }) {
  return (
    <p
      className={cn(
        "text-center text-xs leading-relaxed text-ink/55",
        className
      )}
    >
      By continuing, you agree to the{" "}
      <Link href="/terms" className="font-semibold text-green hover:underline">
        Terms of Service
      </Link>{" "}
      and acknowledge the{" "}
      <Link href="/privacy" className="font-semibold text-green hover:underline">
        Privacy Policy
      </Link>
      .
    </p>
  );
}

/** Secondary text action under primary CTA — meets 44px touch height on mobile. */
export function AuthTextAction({
  children,
  onClick,
  disabled,
  loading = false,
  tone = "green",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  /** Marks the action in flight (spinner + aria-busy). */
  loading?: boolean;
  tone?: "green" | "muted" | "quiet";
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={onClick}
      className={cn(
        "font-mono-num inline-flex min-h-11 w-full items-center justify-center gap-2 text-center text-xs tracking-wide transition-opacity disabled:opacity-40",
        tone === "green" && "text-green",
        tone === "muted" && "text-ink/50",
        tone === "quiet" && "text-ink/40",
        className
      )}
    >
      {loading && <Spinner className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

/** Soft status / notice banner used in auth forms. */
export function AuthNotice({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "success" | "danger";
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border px-3.5 py-3 text-[13px] leading-relaxed sm:text-sm",
        tone === "success" &&
          "border-green/20 bg-green/[0.06] text-green-deep",
        tone === "info" && "border-line bg-ink/[0.03] text-ink/70",
        tone === "danger" && "border-danger/20 bg-danger/[0.05] text-danger"
      )}
      role={tone === "danger" ? "alert" : "status"}
    >
      {children}
    </div>
  );
}
