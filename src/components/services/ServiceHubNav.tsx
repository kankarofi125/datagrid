"use client";

import { useEffect, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { useReducedMotion } from "framer-motion";
import { SERVICES } from "@/components/layout/places";
import { Glyph } from "@/components/ui/Glyph";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import {
  SERVICE_OPTIONS,
  type ServiceKey,
} from "@/components/services/service-options";

const HEADINGS: Record<ServiceKey, string> = {
  data: "Buy data",
  airtime: "Buy airtime",
  electricity: "Pay electricity",
  cable: "Cable TV",
  pins: "Exam pins",
  identity: "Identity checks",
};

export function ServiceHubNav({
  active,
  off,
}: {
  active: ServiceKey;
  /** Switched off by an admin. */
  off: readonly ServiceKey[];
}) {
  const prefersReduced = useReducedMotion();
  const activeRef = useRef<HTMLAnchorElement | null>(null);
  const [optimistic, setOptimistic] = useState<{
    key: ServiceKey;
    fromActive: ServiceKey;
  } | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  // The icon pops for a tile the customer picked, not on first load.
  const [tapped, setTapped] = useState<ServiceKey | null>(null);

  const displayActive =
    optimistic && optimistic.fromActive === active ? optimistic.key : active;

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [displayActive, prefersReduced]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current != null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  function handleSelect(key: ServiceKey) {
    if (key === active) {
      setOptimistic(null);
      return;
    }
    setTapped(key);
    setOptimistic({ key, fromActive: active });
    if (resetTimerRef.current != null) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      setOptimistic(null);
    }, 2400);
  }

  return (
    <section className="pb-gutter pt-1 lg:px-gutter lg:pt-0">
      {/* The bar at the top already says where this is. */}
      <h1 className="sr-only">{HEADINGS[active]}</h1>
      <nav
        aria-label="Services"
        className="no-scrollbar flex snap-x scroll-px-3 gap-gutter overflow-x-auto px-3 md:grid md:grid-cols-6 md:overflow-visible lg:px-0"
      >
        {SERVICE_OPTIONS.map((service) => {
          const isSelected = displayActive === service.key;
          const isOff = off.includes(service.key);
          const place = SERVICES.find((s) => s.href === `/services?service=${service.key}`)!;
          return (
            <Link
              key={service.key}
              ref={isSelected ? activeRef : undefined}
              href={place.href}
              onClick={() => handleSelect(service.key)}
              prefetch
              data-haptic="selection"
              data-selected={isSelected}
              aria-current={isSelected ? "page" : undefined}
              className={cn(
                "pressable relative flex h-[5.5rem] w-[5.5rem] shrink-0 snap-start flex-col justify-between p-3 md:w-auto md:min-w-0 lg:h-24 lg:p-4",
                isSelected ? "forest-card" : "surface surface-interactive text-ink"
              )}
            >
              <Glyph
                name={place.glyph}
                size={26}
                lit={isSelected}
                cut={isSelected ? "var(--forest)" : "var(--card)"}
                className={cn(isOff && "opacity-45", isSelected && tapped === service.key && "pop")}
              />
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold lg:text-sm">{place.label}</span>
                {isOff && <span className="block truncate text-[11px] leading-3 text-ink/65">Unavailable</span>}
              </span>
              <PendingIndicator />
            </Link>
          );
        })}
      </nav>
    </section>
  );
}

function PendingIndicator() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return <Spinner className="absolute right-2.5 top-2.5 h-3 w-3" />;
}
