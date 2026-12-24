"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { answerNotice, isNoticeAnswered, isNoticeClear, onNoticeChange } from "@/lib/cookie-notice";
import { resolveMarketingDestination } from "@/lib/domains";

/** How long after the page is ready the card comes in. */
const DELAY_MS = 900;

/*
 * Where it sits and when it stands aside are read from the page itself with :has(),
 * because sign-in changes step without a page load.
 */
const PLACE = cn(
  "pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] z-[45]",
  "sm:right-auto sm:w-[380px] lg:w-[360px]",
  // The website on a desktop: one slim row, so it stays clear of the main buttons.
  "[body:not(:has([data-auth-step]))_&]:lg:inset-x-0 [body:not(:has([data-auth-step]))_&]:lg:bottom-4 [body:not(:has([data-auth-step]))_&]:lg:mx-auto [body:not(:has([data-auth-step]))_&]:lg:w-fit",
  // Sign-in: phones have no room below the form, so it goes over the logo bar.
  "[body:has([data-auth-step])_&]:max-lg:top-[calc(env(safe-area-inset-top,0px)+0.5rem)] [body:has([data-auth-step])_&]:max-lg:bottom-auto",
  "[body:has([data-auth-step])_&]:sm:max-lg:inset-x-0 [body:has([data-auth-step])_&]:sm:max-lg:mx-auto [body:has([data-auth-step])_&]:sm:max-lg:w-[340px]",
  // On a desktop the form side is full, so it sits on the art, between the logo and the title.
  "[body:has([data-auth-step])_&]:lg:left-[calc(25vw-180px)] [body:has([data-auth-step])_&]:lg:top-30 [body:has([data-auth-step])_&]:lg:bottom-auto"
);

/** On the card itself, so it fades out and back with the same transition it arrived with. */
const STAND_ASIDE = cn(
  // The later sign-in steps.
  "[html:has([data-auth-step]:not([data-auth-step=identify]):not([data-auth-step=details]))_&]:pointer-events-none [html:has([data-auth-step]:not([data-auth-step=identify]):not([data-auth-step=details]))_&]:invisible [html:has([data-auth-step]:not([data-auth-step=identify]):not([data-auth-step=details]))_&]:opacity-0",
  // The website menu, open over it.
  "[body:has(#marketing-menu:not([inert]))_&]:max-lg:pointer-events-none [body:has(#marketing-menu:not([inert]))_&]:max-lg:invisible [body:has(#marketing-menu:not([inert]))_&]:max-lg:opacity-0",
  // Typing on a phone, where the keyboard leaves no room.
  "pointer-coarse:max-lg:[body:not(:has([data-auth-step])):has(input:focus)_&]:pointer-events-none pointer-coarse:max-lg:[body:not(:has([data-auth-step])):has(input:focus)_&]:invisible pointer-coarse:max-lg:[body:not(:has([data-auth-step])):has(input:focus)_&]:opacity-0"
);

export function CookieNotice() {
  // Re-checked on every page, for the ones that never show it.
  usePathname();
  // "Clear" on the server: pages are cached, so only the browser can decide.
  const clear = useSyncExternalStore(onNoticeChange, isNoticeClear, () => true);
  return clear ? null : <Card />;
}

function Card() {
  const answered = useSyncExternalStore(onNoticeChange, isNoticeAnswered, () => true);
  const [due, setDue] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDue(true), DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const open = due && !answered;
  const href = resolveMarketingDestination("/privacy#cookies");

  return (
    <div className={PLACE}>
      <section
        aria-label="Cookie notice"
        className={cn(
          "surface shadow-lift!",
          "motion-safe:transition-[opacity,translate,visibility] motion-safe:duration-300 motion-safe:ease-(--ease-out-expo) [html.low-data_&]:transition-none",
          open
            // No `visible` here: it would override the wrapper when that stands aside.
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "invisible translate-y-3 opacity-0 [body:has([data-auth-step])_&]:max-lg:-translate-y-3",
          STAND_ASIDE
        )}
      >
        <div className="p-3.5 [body:has([data-auth-step])_&]:max-lg:hidden [body:not(:has([data-auth-step]))_&]:lg:hidden">
          <div className="flex gap-3">
            <Tile className="h-10 w-10" />
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-ink">We use cookies</p>
              <p className="mt-0.5 text-[13px] leading-snug text-ink/72">
                Only to keep you signed in, protect your account and remember your settings. None are for
                ads.
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-2 pl-13">
            <Button variant="secondary" className="min-w-28" onClick={answerNotice}>
              Got it
            </Button>
            <a
              href={href}
              className="inline-flex h-11 items-center rounded-control px-3 text-sm font-semibold text-brand hover:bg-well"
            >
              Read more
            </a>
          </div>
        </div>

        <div className="hidden items-center gap-2.5 p-2 pl-3 [body:has([data-auth-step])_&]:max-lg:flex [body:not(:has([data-auth-step]))_&]:lg:flex">
          <Tile className="h-8 w-8" />
          <p className="min-w-0 flex-1 text-xs leading-snug text-ink/80 lg:pr-3 lg:text-[13px]">
            <span className="lg:hidden">Only the cookies DataGrid needs.</span>
            <span className="max-lg:hidden">
              We only use cookies that keep you signed in, protect your account and remember your settings.
            </span>{" "}
            <a href={href} className="relative whitespace-nowrap py-3.5 font-semibold text-brand">
              Read more
            </a>
          </p>
          <Button variant="secondary" className="px-3.5" onClick={answerNotice}>
            Got it
          </Button>
        </div>
      </section>
    </div>
  );
}

function Tile({ className }: { className: string }) {
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full bg-info-soft text-forest", className)}>
      <Icon name="cookie" size={18} />
    </span>
  );
}
