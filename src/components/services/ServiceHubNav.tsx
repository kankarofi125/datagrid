"use client";

import { useEffect, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { DashboardIcon } from "@/components/dashboard/DashboardIcon";
import { cn } from "@/lib/cn";
import {
  SERVICE_OPTIONS,
  type ServiceKey,
} from "@/components/services/service-options";

export function ServiceHubNav({ active }: { active: ServiceKey }) {
  const prefersReduced = useReducedMotion();
  const activeRef = useRef<HTMLAnchorElement | null>(null);
  const [optimistic, setOptimistic] = useState<{
    key: ServiceKey;
    fromActive: ServiceKey;
  } | null>(null);
  const resetTimerRef = useRef<number | null>(null);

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
    setOptimistic({ key, fromActive: active });
    if (resetTimerRef.current != null) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      setOptimistic(null);
    }, 2400);
  }

  return (
    <section className="relative z-10 px-3.5 pb-1 pt-2 lg:static lg:px-7 lg:pb-0 lg:pt-6 xl:px-9">
      <div className="mb-4 hidden items-end justify-between gap-4 lg:flex">
        <div>
          <p className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.15em] text-green">
            Instant Checkout
          </p>
          <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink">
            Services &amp; Bills
          </h1>
        </div>
        <p className="max-w-sm text-right text-xs leading-relaxed text-ink/52">
          Instant VTU delivery &amp; official identity verification with automatic refund protection.
        </p>
      </div>

      <LayoutGroup id="service-hub-plate">
        <div className="no-scrollbar scroll-fade-x -mx-3.5 flex snap-x gap-2 overflow-x-auto px-3.5 lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-2 lg:overflow-visible lg:px-0">
          {SERVICE_OPTIONS.map((service) => {
            const isSelected = displayActive === service.key;
            return (
              <ServiceNavLink
                key={service.key}
                service={service}
                active={isSelected}
                prefersReduced={Boolean(prefersReduced)}
                onSelect={() => handleSelect(service.key)}
                activeRef={isSelected ? activeRef : undefined}
              />
            );
          })}
        </div>
      </LayoutGroup>
    </section>
  );
}

function ServiceNavLink({
  service,
  active,
  prefersReduced,
  onSelect,
  activeRef,
}: {
  service: (typeof SERVICE_OPTIONS)[number];
  active: boolean;
  prefersReduced: boolean;
  onSelect: () => void;
  activeRef?: React.RefObject<HTMLAnchorElement | null>;
}) {
  return (
    <Link
      ref={activeRef}
      href={`/services?service=${service.key}`}
      onClick={onSelect}
      prefetch
      data-haptic="selection"
      aria-current={active ? "page" : undefined}
      className={cn(
        "pressable relative flex min-h-[42px] shrink-0 snap-center items-center gap-2 overflow-hidden rounded-full border px-3.5 py-2 transition-colors duration-200 lg:min-h-[54px] lg:min-w-0 lg:gap-2 lg:rounded-[16px] lg:px-3 lg:py-2.5",
        active
          ? "border-[#0b3e2b] text-white"
          : "border-ink/[0.08] bg-white text-ink hover:border-green/35 hover:bg-white"
      )}
    >
      {active && (
        <motion.span
          layoutId="service-hub-active-pill"
          transition={
            prefersReduced
              ? { duration: 0.12 }
              : { type: "spring", stiffness: 290, damping: 21, mass: 0.9 }
          }
          aria-hidden
          style={{
            boxShadow:
              "inset 0 1px 1.5px rgba(255,255,255,0.34), inset 0 -1.5px 3px rgba(167,243,208,0.28), 0 8px 18px -12px rgba(22,134,83,0.65)",
          }}
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-full bg-gradient-to-br from-[#219c67] via-[#168653] to-[#0f6b43] lg:rounded-[15px]"
        >
          <span className="pointer-events-none absolute inset-x-1.5 top-[1px] h-[44%] rounded-full bg-gradient-to-b from-white/[0.24] to-transparent" />
          {!prefersReduced && (
            <motion.span
              key={`service-glint-${service.key}`}
              initial={{ x: "-115%", opacity: 0.75 }}
              animate={{ x: "140%", opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-y-0 left-0 w-[62%] -skew-x-12 bg-gradient-to-r from-transparent via-white/32 to-transparent"
            />
          )}
        </motion.span>
      )}

      <motion.span
        initial={false}
        animate={
          prefersReduced
            ? undefined
            : active
              ? { scale: [1, 1.16, 0.97, 1.05], y: [0, -2, 0.4, 0] }
              : { scale: 1, y: 0 }
        }
        transition={
          active
            ? { duration: 0.44, times: [0, 0.36, 0.7, 1], ease: "easeOut" }
            : { type: "spring", stiffness: 360, damping: 24 }
        }
        className={cn(
          "relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors duration-200 lg:h-8 lg:w-8 lg:rounded-[10px]",
          active ? "bg-white/14 text-[#86efac]" : "bg-[#f5f4ef] text-[#0b4a33]"
        )}
      >
        <DashboardIcon name={service.icon} className="h-4 w-4" />
      </motion.span>
      <span className="relative z-10 min-w-0">
        <span className="block whitespace-nowrap text-xs font-semibold">
          {service.label}
        </span>
        <span
          className={cn(
            "hidden truncate text-[10.5px] transition-colors duration-200 lg:block",
            active ? "text-white/62" : "text-ink/48"
          )}
        >
          {service.detail}
        </span>
      </span>
      <PendingIndicator active={active} />
    </Link>
  );
}

function PendingIndicator({ active }: { active: boolean }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <span
      className={cn(
        "absolute right-2 top-2 z-10 h-2 w-2 animate-spin rounded-full border-[1.5px]",
        active
          ? "border-white/25 border-t-[#86efac]"
          : "border-green/20 border-t-green"
      )}
      aria-hidden
    />
  );
}
