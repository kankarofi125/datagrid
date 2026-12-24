"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AuthMosaic } from "@/components/auth/AuthMosaic";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import { resolveMarketingDestination } from "@/lib/domains";

/** The forest tile with the mosaic: beside the form on a computer, above it on a phone. */
export const AUTH_TILE =
  "on-forest relative isolate overflow-hidden rounded-[26px] bg-forest transition-[height] duration-500 ease-(--ease-out-expo) motion-reduce:transition-none lg:h-full! lg:rounded-[28px]";
export const AUTH_TILE_HEIGHT = {
  tall: "h-[clamp(9rem,31dvh,17rem)]",
  short: "h-[clamp(7.5rem,19dvh,10.5rem)]",
  /** Code and PIN steps, and any step while a phone's keyboard is open: only the bar is left. */
  bar: "h-17",
} as const;
export const AUTH_FRAME =
  "relative flex min-h-dvh flex-col bg-canvas lg:grid lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]";
export const AUTH_TILE_COLUMN =
  "z-10 px-2 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] lg:sticky lg:top-0 lg:h-dvh lg:min-h-[38rem] lg:p-gutter lg:pr-0";

/**
 * Frame of sign-in and sign-up.
 * `start`: heading and form, left-aligned. `code`: a code or PIN, centred, with only a
 * bar left of the tile on phones so the boxes stay above the keyboard.
 */
export function AuthShell({
  scene,
  stepKey,
  title,
  description,
  size = "tall",
  progress,
  onBack,
  backLabel = "Back",
  backDisabled,
  footerNote,
  children,
}: {
  scene: "start" | "code";
  /** Identifies the wizard step. */
  stepKey: string;
  title: string;
  description?: ReactNode;
  size?: "tall" | "short";
  progress?: { labels: string[]; index: number };
  onBack?: () => void;
  backLabel?: string;
  backDisabled?: boolean;
  footerNote?: ReactNode;
  children: ReactNode;
}) {
  const [homeHref, setHomeHref] = useState("/");
  useEffect(() => {
    const resolved = resolveMarketingDestination("/");
    if (resolved === "/") return;
    const frame = requestAnimationFrame(() => setHomeHref(resolved));
    return () => cancelAnimationFrame(frame);
  }, []);

  const code = scene === "code";
  const pill =
    "inline-flex min-h-11 items-center gap-1.5 rounded-control pl-3 pr-4 text-[13px] font-semibold transition-colors disabled:opacity-50";
  const back = (tone: string) =>
    onBack ? (
      <button type="button" onClick={onBack} disabled={backDisabled} className={cn(pill, tone)}>
        <Icon name="arrow-left" size={16} strokeWidth={2.1} />
        {backLabel}
      </button>
    ) : (
      <a href={homeHref} className={cn(pill, tone)}>
        <Icon name="arrow-left" size={16} strokeWidth={2.1} />
        Home
      </a>
    );

  return (
    <div data-auth-step={stepKey} className={AUTH_FRAME}>
      <div className={AUTH_TILE_COLUMN}>
        <div
          className={cn(
            AUTH_TILE,
            AUTH_TILE_HEIGHT[code ? "bar" : size],
            "[@media(max-height:480px)]:h-17"
          )}
        >
          <AuthMosaic
            className={cn(
              "transition-opacity duration-300 lg:opacity-100!",
              code && "opacity-0",
              "[@media(max-height:480px)]:opacity-0"
            )}
          />
          <a
            data-clear
            href={homeHref}
            aria-label="DataGrid home"
            className="absolute left-3 top-3 inline-flex min-h-11 items-center rounded-control px-2 lg:left-6 lg:top-6"
          >
            <BrandLogo variant="lockup" className="lg:text-2xl" />
          </a>
          <div data-clear className="absolute right-3 top-3 lg:hidden">
            {back("bg-white/12 text-white hover:bg-white/20")}
          </div>
          <p
            data-clear
            aria-hidden
            className="display absolute bottom-7 left-8 hidden max-w-[9.2em] text-[clamp(2.5rem,4.1vw,4.25rem)] text-white lg:block"
          >
            Data, airtime and bills. <br />
            One wallet.
          </p>
        </div>
      </div>

      <main id="main" className="flex min-w-0 flex-1 flex-col pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:min-h-dvh">
        <div className="hidden h-20 shrink-0 items-center px-8 lg:flex">{back("-ml-3 text-ink hover:bg-well-2")}</div>

        <div
          className={cn(
            "mx-auto flex w-full max-w-[27.5rem] flex-1 flex-col px-5 sm:px-6",
            code ? "pt-[clamp(1.25rem,7dvh,5rem)] lg:justify-center lg:pt-0" : "pt-7 lg:justify-center lg:pt-0",
            "[@media(max-height:480px)]:pt-4"
          )}
        >
          {progress && <Progress {...progress} centred={code} />}
          {/* A new step arrives as one piece; nothing fades out first, so there is no empty moment. */}
          <div key={stepKey} className="rise-group">
            <div className={cn(code && "text-center")}>
              <h1
                className={cn(
                  "display text-ink",
                  code ? "text-[clamp(1.75rem,7.6vw,2.25rem)]" : "text-[clamp(2rem,9vw,2.75rem)] lg:text-[2.75rem]",
                  "[@media(max-height:480px)]:text-2xl"
                )}
              >
                {title}
              </h1>
              {/* Keeps its height when empty, so nothing below moves while a code is checked. */}
              <div
                className={cn(
                  "mt-2.5 min-h-[1.5em] text-[15px] leading-normal text-ink/72",
                  code && "mx-auto min-h-[3em] max-w-[24em]",
                  "[@media(max-height:480px)]:mt-1 [@media(max-height:480px)]:text-[13px]"
                )}
              >
                {description}
              </div>
            </div>
            <div className={cn(code ? "mt-5" : "mt-6", "[@media(max-height:480px)]:mt-2")}>{children}</div>
          </div>
        </div>

        {footerNote ? <footer className="mt-auto px-5 pt-8 sm:px-6">{footerNote}</footer> : null}
      </main>
    </div>
  );
}

/** Sign-up steps as squares: done and current ones are filled, the current one is lit. */
function Progress({ labels, index, centred }: { labels: string[]; index: number; centred: boolean }) {
  return (
    <p className={cn("mb-4 flex items-center gap-1.5", centred && "justify-center")}>
      <span className="sr-only">
        Step {index + 1} of {labels.length}: {labels[index]}
      </span>
      {labels.map((label, i) => (
        <span
          key={label}
          aria-hidden
          className={cn(
            "h-3 w-3 rounded-[4px] transition-colors duration-300",
            i === index ? "bg-brand" : i < index ? "bg-forest" : "bg-line-strong"
          )}
        />
      ))}
      <span aria-hidden className="ml-1 text-[13px] font-semibold text-ink/72">
        {labels[index]}
      </span>
    </p>
  );
}

/** Plain links: the public site has an address of its own, which the router cannot load from. */
export function AuthLegalFooter({ className }: { className?: string }) {
  return (
    <p className={cn("mx-auto max-w-[24.5rem] text-xs leading-relaxed text-ink/70 lg:pb-3", className)}>
      By continuing, you agree to the{" "}
      <a href="/terms" className="font-semibold text-brand hover:underline">
        Terms of Service
      </a>{" "}
      and acknowledge the{" "}
      <a href="/privacy" className="font-semibold text-brand hover:underline">
        Privacy Policy
      </a>
      .
    </p>
  );
}

/** Quiet action under the main one. 44px tall for thumbs. */
export function AuthTextAction({
  children,
  onClick,
  disabled,
  loading = false,
  tone = "brand",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  /** Marks the action in flight (spinner + aria-busy). */
  loading?: boolean;
  tone?: "brand" | "muted";
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={onClick}
      className={cn(
        "num inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control text-center text-sm font-semibold transition-colors hover:bg-well-2 disabled:pointer-events-none disabled:opacity-50",
        tone === "brand" ? "text-brand" : "text-ink/72",
        className
      )}
    >
      {loading && <Spinner className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

/** Status or notice in a sign-in form. */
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
        "flex items-start gap-2.5 rounded-control px-3.5 py-3 text-sm leading-normal",
        tone === "success" && "bg-success-soft text-success",
        tone === "info" && "bg-info-soft text-info",
        tone === "danger" && "bg-danger-soft text-danger"
      )}
      role={tone === "danger" ? "alert" : "status"}
    >
      <Icon
        name={tone === "success" ? "check-circle" : tone === "danger" ? "alert" : "info"}
        size={16}
        className="mt-0.5"
      />
      <span className="min-w-0">{children}</span>
    </div>
  );
}
