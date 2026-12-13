"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { cn } from "@/lib/cn";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/Button";
import {
  groupShellNav,
  isShellNavActive,
  type ShellNavItem,
} from "@/components/layout/shell-nav";

type FooterLink = {
  href: string;
  label: string;
  compactLabel: string;
  accent?: boolean;
  external?: boolean;
};

export function ShellSidebar({
  items,
  homeHref,
  brand,
  subtitle,
  identity,
  ariaLabel,
  footerLinks = [],
  actionLabel,
  actionCompactLabel = "OUT",
  onAction,
}: {
  items: readonly ShellNavItem[];
  homeHref: string;
  brand: string;
  subtitle: string;
  identity?: string;
  ariaLabel: string;
  footerLinks?: FooterLink[];
  actionLabel?: string;
  actionCompactLabel?: string;
  onAction?: () => void | Promise<void>;
}) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [pending, startTransition] = useTransition();
  const groups = useMemo(() => groupShellNav(items), [items]);

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col border-r border-white/8 bg-green-deep text-paper transition-[width] duration-300 ease-[cubic-bezier(.16,1,.3,1)]",
        collapsed ? "w-[76px]" : "w-[238px]"
      )}
    >
      <div
        className={cn(
          "flex pb-4 pt-5",
          collapsed
            ? "flex-col items-center gap-3 px-2"
            : "items-center justify-between gap-3 px-5"
        )}
      >
        <Link
          href={homeHref}
          className={cn("flex min-w-0 items-center gap-3", collapsed && "justify-center")}
          aria-label={collapsed ? `${brand} home` : undefined}
        >
          <span className="sr-only">{brand}</span>
          <span className={cn("min-w-0", collapsed && "flex justify-center")}>
            <BrandLogo
              variant="mark"
              tone="inverse"
              alt=""
              priority
              className={collapsed ? "w-9" : "w-11"}
            />
            {!collapsed && (
              <span className="mt-1.5 block whitespace-nowrap text-center font-mono-num text-[9px] font-semibold tracking-[0.16em] text-paper/55">
                {subtitle}
              </span>
            )}
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-white/10 bg-white/[0.05] text-paper/52 transition hover:bg-white/10 hover:text-paper"
        >
          <CollapseIcon collapsed={collapsed} />
        </button>
      </div>

      {!collapsed && identity && (
        <p className="mx-5 mb-2 truncate border-t border-white/10 pt-3 font-mono-num text-[11px] text-paper/65">
          {identity}
        </p>
      )}

      <nav
        className={cn("flex-1 overflow-y-auto pb-4 pt-2", collapsed ? "px-2" : "px-3")}
        aria-label={ariaLabel}
      >
        {groups.map((group, groupIndex) => (
          <div
            key={group.label}
            className={cn(groupIndex > 0 && "mt-5 border-t border-white/8 pt-4")}
          >
            <p
              className={cn(
                "mb-1.5 px-3 font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/48",
                collapsed && "sr-only"
              )}
            >
              {group.label}
            </p>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active = isShellNavActive(path, item);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-[13px] transition",
                        collapsed && "justify-center px-2",
                        active
                          ? "bg-white/[0.11] font-semibold text-paper shadow-[0_1px_0_rgba(255,255,255,0.08)_inset]"
                          : "text-paper/68 hover:bg-white/[0.06] hover:text-paper"
                      )}
                    >
                      {active && (
                        <span className="absolute left-0 h-5 w-1 rounded-r-full bg-amber" />
                      )}
                      <span
                        className={cn(
                          "w-5 font-mono-num text-[10px] font-semibold",
                          collapsed && "w-auto text-[10px]",
                          active ? "text-amber" : "text-paper/38"
                        )}
                      >
                        {item.mono}
                      </span>
                      <span className={collapsed ? "sr-only" : undefined}>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("border-t border-white/8", collapsed ? "p-2" : "p-4")}>
        {onAction && actionLabel && (
          <Button
            type="button"
            variant="amber"
            size="sm"
            fullWidth
            disabled={pending}
            title={collapsed ? actionLabel : undefined}
            className={cn(
              "mb-2",
              collapsed
                ? "h-9 px-1 font-mono-num text-[9px] tracking-wide"
                : "justify-between px-3 text-xs"
            )}
            onClick={() => {
              startTransition(async () => {
                await onAction();
              });
            }}
          >
            <span>{pending ? "…" : collapsed ? actionCompactLabel : actionLabel}</span>
            {!collapsed && !pending && <span aria-hidden>→</span>}
          </Button>
        )}
        <div className={cn("grid gap-2", collapsed ? "grid-cols-1" : "grid-cols-2")}>
          {footerLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              title={collapsed ? link.label : undefined}
              target={link.external ? "_blank" : undefined}
              rel={link.external ? "noreferrer" : undefined}
              className={cn(
                "flex min-h-9 items-center rounded-xl bg-white/[0.06] px-2.5 font-mono-num text-[10px] font-semibold tracking-wide transition hover:bg-white/[0.11] hover:text-paper",
                collapsed ? "justify-center" : "justify-between",
                link.accent ? "text-amber" : "text-paper/65"
              )}
            >
              <span>{collapsed ? link.compactLabel : link.label}</span>
              {!collapsed && <span aria-hidden>↗</span>}
            </Link>
          ))}
        </div>
      </div>
    </aside>
  );
}

function CollapseIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path
        d={collapsed ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
