"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { formatKycTierLabel, getUserInitials } from "@/components/layout/app-nav";
import {
  ACTIVITY,
  BUY,
  HELP,
  HOME,
  isAt,
  MORE,
  SERVICES,
  WALLET,
  type Place,
} from "@/components/layout/places";
import { Glyph } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { performClientLogout } from "@/lib/auth/client-logout";
import { cn } from "@/lib/cn";
import { resolveAuthDestination } from "@/lib/domains";

const CELL =
  "relative flex h-14 w-full flex-col items-center justify-center gap-1.5 rounded-[18px] text-[11px] font-semibold leading-none transition-colors [@media(max-height:760px)]:h-[3.125rem]";

/** Desktop navigation: one narrow forest tile. */
export function AppRail({ name, phone, kycTier }: { name?: string; phone?: string; kycTier?: string }) {
  const path = usePathname();
  const [leaving, startLeaving] = useTransition();
  const who = name?.trim() || phone || "DataGrid member";

  const cell = (place: Place) => {
    const at = isAt(path, place);
    return (
      <Link
        href={place.href}
        aria-current={at ? "page" : undefined}
        title={place.badge ? `${place.label} (${place.badge.toLowerCase()})` : undefined}
        className={cn(CELL, at ? "bg-white/14 text-white" : "text-white/72 hover:bg-white/8 hover:text-white")}
      >
        <Glyph name={place.glyph} size={22} lit={at || place === BUY} cut="var(--forest)" />
        {place.label}
      </Link>
    );
  };

  return (
    <aside className="on-forest sticky top-gutter z-30 ml-gutter hidden h-[calc(100dvh-2*var(--gutter))] w-[92px] shrink-0 flex-col items-center rounded-[28px] bg-forest p-2 lg:flex">
      <Link
        href="/dashboard"
        aria-label="DataGrid home"
        className="group grid h-16 w-full shrink-0 place-items-center rounded-[18px] [@media(max-height:760px)]:h-13"
      >
        <BrandLogo alt="" className="w-8 transition-transform duration-300 ease-(--ease-land) group-hover:rotate-90" />
      </Link>

      <nav
        aria-label="Main"
        className="slide-nav mt-1 flex w-full flex-col gap-1"
        style={{ "--slide-bg": "rgb(255 255 255 / 0.14)", "--slide-radius": "18px" } as React.CSSProperties}
      >
        {cell(HOME)}
        {/* The services open beside it; the link itself goes to the overview. */}
        <div className="group/buy relative">
          {cell(BUY)}
          <div className="invisible absolute -top-2 left-full z-40 pl-4 opacity-0 transition-[opacity,visibility] delay-75 duration-150 group-focus-within/buy:visible group-focus-within/buy:opacity-100 group-hover/buy:visible group-hover/buy:opacity-100">
            <ul className="float-card grid w-[25rem] grid-cols-2 gap-1.5 p-2">
              {SERVICES.map((service) => (
                <li key={service.href}>
                  <Link
                    href={service.href}
                    className="flex items-center gap-3 rounded-[16px] p-2.5 text-left hover:bg-well"
                  >
                    <span className="icon-tile">
                      <Glyph name={service.glyph} size={22} cut="var(--well)" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">{service.label}</span>
                      <span className="block truncate text-xs text-ink/65">{service.note}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
        {[WALLET, ACTIVITY, ...MORE].map((place) => (
          <div key={place.href}>{cell(place)}</div>
        ))}
      </nav>

      <div className="mt-auto flex w-full flex-col items-center gap-1">
        {cell(HELP)}
        <Link
          href="/settings"
          aria-current={path.startsWith("/settings") ? "page" : undefined}
          aria-label={`${who}, ${formatKycTierLabel(kycTier)}. Profile and security`}
          title={`${who} · ${formatKycTierLabel(kycTier)}`}
          className="num mt-1 grid h-11 w-11 place-items-center rounded-[14px] bg-white/14 text-[13px] font-bold text-white transition-colors hover:bg-white/24 aria-[current=page]:bg-white aria-[current=page]:text-paper-ink"
        >
          {getUserInitials(name, phone)}
        </Link>
        <button
          type="button"
          disabled={leaving}
          title="Sign out"
          aria-label="Sign out"
          onClick={() =>
            startLeaving(async () => {
              await performClientLogout("/api/auth/logout", resolveAuthDestination("/login"));
            })
          }
          className="grid h-10 w-11 place-items-center rounded-[14px] text-white/65 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
        >
          <Icon name="logout" size={18} />
        </button>
      </div>
    </aside>
  );
}
