"use client";

import { useEffect, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { useReducedMotion } from "framer-motion";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import {
  SERVICE_OPTIONS,
  type ServiceKey,
} from "@/components/services/service-options";

const HEADINGS: Record<ServiceKey, { title: string; description: string }> = {
  data: { title: "Buy data", description: "Pick a plan for any Nigerian number." },
  airtime: { title: "Buy airtime", description: "Top up any network." },
  electricity: { title: "Pay electricity", description: "Check your meter name, then pay." },
  cable: { title: "Cable TV", description: "Check your smartcard name, then renew." },
  pins: { title: "Exam pins", description: "Result-checker pins, delivered in the app." },
  identity: { title: "Identity checks", description: "NIN, BVN, TIN and CAC lookups." },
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
    <section className="px-3.5 pt-4 sm:px-5 lg:px-7 lg:pt-6 xl:px-9">
      <div className="max-w-6xl">
        <div key={active} className="rise">
          <h1 className="text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink lg:text-[28px]">
            {HEADINGS[active].title}
          </h1>
          <p className="mt-1 text-sm text-ink/65">{HEADINGS[active].description}</p>
        </div>

        <nav
          aria-label="Services"
          className="rise no-scrollbar -mx-3.5 mt-3 [--i:1] flex snap-x gap-2 overflow-x-auto px-3.5 py-1 sm:-mx-5 sm:px-5 lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0"
        >
          {SERVICE_OPTIONS.map((service) => {
            const isSelected = displayActive === service.key;
            const isOff = off.includes(service.key);
            return (
              <Link
                key={service.key}
                ref={isSelected ? activeRef : undefined}
                href={`/services?service=${service.key}`}
                onClick={() => handleSelect(service.key)}
                prefetch
                data-haptic="selection"
                data-selected={isSelected}
                aria-current={isSelected ? "page" : undefined}
                className="option-card pressable flex min-h-[4.5rem] w-[5.25rem] shrink-0 snap-center flex-col items-center justify-center gap-1.5 px-1 py-2 text-center lg:w-auto lg:min-w-0"
              >
                <Icon
                  name={service.icon}
                  size={22}
                  className={cn(
                    isOff ? "text-ink/45" : isSelected && "text-brand",
                    isSelected && tapped === service.key && "pop"
                  )}
                />
                <span className="max-w-full truncate text-xs font-semibold">
                  {service.label}
                </span>
                {isOff && <span className="-mt-1 text-[11px] leading-4 text-ink/60">Unavailable</span>}
                <PendingIndicator />
              </Link>
            );
          })}
        </nav>
      </div>
    </section>
  );
}

function PendingIndicator() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return <Spinner className="absolute right-1.5 top-1.5 h-3 w-3 text-brand" />;
}
