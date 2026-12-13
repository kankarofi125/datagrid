"use client";

import { useEffect, useRef } from "react";
import Link, { useLinkStatus } from "next/link";
import { DashboardIcon } from "@/components/dashboard/DashboardIcon";
import { cn } from "@/lib/cn";
import { SERVICE_OPTIONS, type ServiceKey } from "@/components/services/service-options";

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
    <section className="sticky top-[68px] z-20 border-b border-line bg-paper/92 px-3.5 py-2.5 backdrop-blur-md lg:static lg:bg-white/75 lg:px-8 lg:py-5 xl:px-10">
      <div className="mb-4 hidden items-end justify-between gap-4 lg:flex">
        <div>
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
            One checkout desk
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-ink">
            Services
          </h1>
        </div>
        <p className="max-w-sm text-right text-xs leading-relaxed text-ink/50">
          Switch services without leaving your purchase workspace.
        </p>
      </div>

      <div className="no-scrollbar -mx-3.5 flex snap-x gap-2 overflow-x-auto px-3.5 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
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
        "pressable relative flex min-h-11 shrink-0 snap-center items-center gap-2 rounded-xl border px-3 py-2 transition lg:min-w-0 lg:gap-2.5 lg:px-3.5 lg:py-3",
        active
          ? "border-green-deep bg-green-deep text-paper shadow-[0_12px_25px_-16px_rgba(10,46,34,.85)]"
          : "border-line bg-white text-ink hover:border-green/25"
      )}
    >
      <span
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg lg:h-8 lg:w-8",
          active ? "bg-white/12 text-amber" : "bg-green/10 text-green"
        )}
      >
        <DashboardIcon name={service.icon} className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="block whitespace-nowrap text-xs font-semibold">{service.label}</span>
        <span
          className={cn(
            "hidden truncate font-mono-num text-[9px] uppercase tracking-wide lg:block",
            active ? "text-paper/60" : "text-ink/45"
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
        "absolute right-1.5 top-1.5 h-2.5 w-2.5 animate-spin rounded-full border-2",
        active ? "border-paper/25 border-t-amber" : "border-green/20 border-t-green"
      )}
      aria-hidden
    />
  );
}
