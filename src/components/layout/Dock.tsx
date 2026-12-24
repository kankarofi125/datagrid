"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ACTIVITY, BUY, HOME, isAt, WALLET, type Place } from "@/components/layout/places";
import { Glyph } from "@/components/ui/Glyph";
import { cn } from "@/lib/cn";

/** The mark laid out in a row: three forest squares and the lit one. */
const PLACES: Place[] = [HOME, WALLET, ACTIVITY, BUY];

/** Phone navigation. Steps aside while the keyboard or a checkout's pay bar is up (globals.css). */
export function Dock() {
  const path = usePathname();
  // Lights up on the tap, before the next page has arrived.
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function tap(href: string) {
    setTapped({ href, from: path });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setTapped(null), 2600);
  }

  return (
    <nav
      aria-label="Main"
      className="app-tabbar pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] lg:hidden"
    >
      <div
        className="on-forest slide-nav pointer-events-auto mx-auto grid max-w-md grid-cols-4 gap-1.5 rounded-[26px] bg-forest p-1.5 shadow-lift ring-1 ring-(--float-line)"
        style={{ "--slide-bg": "rgb(255 255 255 / 0.14)", "--slide-radius": "20px" } as React.CSSProperties}
      >
        {PLACES.map((place) => {
          const at = tapped?.from === path ? tapped.href === place.href : isAt(path, place);
          // On its own pages the page has the amber button, so this one steps back.
          const lit = place === BUY && !at;
          return (
            <Link
              key={place.href}
              href={place.href}
              onClick={() => tap(place.href)}
              data-haptic="navigation"
              aria-current={at ? "page" : undefined}
              className={cn(
                "pressable relative flex h-14 flex-col items-center justify-center gap-1 rounded-[20px] text-[11px] font-semibold leading-none",
                lit ? "bg-brand text-on-brand" : at ? "bg-white/14 text-white" : "text-white/70"
              )}
            >
              <Glyph
                name={place.glyph}
                size={22}
                lit={at || lit}
                cut="var(--forest)"
                className={lit ? "[--lit:#fff]" : undefined}
              />
              {place.label}
              <Pending />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span aria-hidden className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-[2px] bg-brand pulse-dot" />
  ) : null;
}
