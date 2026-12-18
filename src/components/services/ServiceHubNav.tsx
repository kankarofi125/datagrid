"use client";

import { useEffect, useRef } from "react";
import Link, { useLinkStatus } from "next/link";
import { DashboardIcon } from "@/components/dashboard/DashboardIcon";
import { cn } from "@/lib/cn";
import {
  SERVICE_OPTIONS,
  type ServiceKey,
} from "@/components/services/service-options";

export function ServiceHubNav({ active }: { active: ServiceKey }) {
  const activeRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [active]);

  return (
    <section className="sticky top-[56px] z-20 border-b border-ink/[0.07] bg-[#f5f4ef]/92 px-3.5 py-2.5 backdrop-blur-xl lg:static lg:border-b-0 lg:bg-transparent lg:px-7 lg:pb-0 lg:pt-6 xl:px-9">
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

      <div className="no-scrollbar scroll-fade-x -mx-3.5 flex snap-x gap-2 overflow-x-auto px-3.5 lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-2 lg:overflow-visible lg:px-0">
        {SERVICE_OPTIONS.map((service) => (
          <ServiceNavLink
            key={service.key}
            service={service}
            active={active === service.key}
            activeRef={active === service.key ? activeRef : undefined}
          />
        ))}
      </div>
    </section>
  );
}

function ServiceNavLink({
  service,
  active,
  activeRef,
}: {
  service: (typeof SERVICE_OPTIONS)[number];
  active: boolean;
  activeRef?: React.RefObject<HTMLAnchorElement | null>;
}) {
  return (
    <Link
      ref={activeRef}
      href={`/services?service=${service.key}`}
      prefetch
      aria-current={active ? "page" : undefined}
      className={cn(
        "pressable relative flex min-h-[42px] shrink-0 snap-center items-center gap-2 rounded-full border px-3.5 py-2 transition lg:min-h-[54px] lg:min-w-0 lg:gap-2 lg:rounded-[16px] lg:px-3 lg:py-2.5",
        active
          ? "border-[#0b3e2b] bg-gradient-to-br from-[#104833] to-[#072d20] text-white shadow-[0_10px_22px_-14px_rgba(7,45,32,0.8)]"
          : "border-ink/[0.08] bg-white text-ink hover:border-green/35 hover:bg-white"
      )}
    >
      <span
        className={cn(
          "grid h-7 w-7 shrink-0 place-items-center rounded-full lg:h-8 lg:w-8 lg:rounded-[10px]",
          active ? "bg-white/14 text-[#86efac]" : "bg-[#f5f4ef] text-[#0b4a33]"
        )}
      >
        <DashboardIcon name={service.icon} className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="block whitespace-nowrap text-xs font-semibold">
          {service.label}
        </span>
        <span
          className={cn(
            "hidden truncate text-[10.5px] lg:block",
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
        "absolute right-2 top-2 h-2 w-2 animate-spin rounded-full border-[1.5px]",
        active
          ? "border-white/25 border-t-[#86efac]"
          : "border-green/20 border-t-green"
      )}
      aria-hidden
    />
  );
}
