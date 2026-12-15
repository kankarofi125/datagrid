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
      <div className="app-canvas relative mx-auto flex min-h-[calc(100dvh-2.75rem)] w-full max-w-lg flex-col lg:hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-52 bg-[radial-gradient(ellipse_at_top,rgba(22,134,83,0.12),transparent_70%)]"
          aria-hidden
        />

        <div className="relative flex flex-1 flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 sm:px-5">
          <header className="flex items-center justify-between gap-3">
            <a
              href={homeHref}
              className="inline-flex min-h-11 items-center gap-2.5"
              aria-label="DataGrid home"
            >
              <span className="font-mono-num grid h-9 w-9 place-items-center rounded-[11px] border border-emerald-300/30 bg-gradient-to-br from-[#1a975f] to-[#0a3c29] text-xs font-bold text-white shadow-[0_6px_16px_-8px_rgba(22,134,83,0.85)]">
                DG
              </span>
              <span className="text-[17px] font-bold tracking-[-0.03em] text-ink">
                DataGrid
              </span>
            </a>
            <a
              href={homeHref}
              className="inline-flex min-h-9 items-center rounded-full border border-ink/[0.09] bg-white px-3.5 text-xs font-semibold text-ink/68 shadow-[0_1px_2px_rgba(6,28,20,0.04)]"
            >
              ← Home
            </a>
          </header>

          <div className="mt-5">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-green">
              {brandKicker}
            </p>
            <h1 className="mt-1.5 text-[28px] font-bold leading-[1.08] tracking-[-0.035em] text-ink">
              {title}
            </h1>
            <p className="mt-2 max-w-[22rem] text-[14px] leading-relaxed text-ink/58">
              {description}
            </p>
          </div>

          {rail ? <div className="mt-4">{rail}</div> : null}

          <div className="app-card mt-4 p-4 sm:p-5">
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

        <div className="app-canvas relative flex flex-col justify-between px-10 py-8 lg:col-span-7 xl:px-16">
          <div className="flex items-center justify-end">
            <a
              href={homeHref}
              className="inline-flex min-h-9 items-center rounded-full border border-ink/[0.09] bg-white px-4 text-xs font-semibold text-ink/68 shadow-[0_1px_2px_rgba(6,28,20,0.04)] transition hover:border-green/35 hover:text-green"
            >
              ← Back to DataGrid
            </a>
          </div>

          <div className="mx-auto my-auto w-full max-w-[436px] py-6">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-green">
              {brandKicker}
            </p>
            <h2 className="mt-1.5 text-[32px] font-bold leading-tight tracking-[-0.035em] text-ink xl:text-[36px]">
              {title}
            </h2>
            <p className="mt-2 text-[14.5px] leading-relaxed text-ink/58">
              {description}
            </p>
            {rail ? <div className="mt-6">{rail}</div> : null}
            <div className="app-card mt-5 p-6 sm:p-7">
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
