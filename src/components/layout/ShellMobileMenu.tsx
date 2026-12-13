"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Sheet } from "@/components/ui/Sheet";
import {
  groupShellNav,
  isShellNavActive,
  type ShellNavItem,
} from "@/components/layout/shell-nav";
import { HeaderIconButton } from "@/components/layout/ShellHeaders";

export function ShellMenuButton({
  label,
  expanded,
  onClick,
}: {
  label: string;
  expanded: boolean;
  onClick: () => void;
}) {
  return (
    <HeaderIconButton label={label} expanded={expanded} onClick={onClick}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d={expanded ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h12"}
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
    </HeaderIconButton>
  );
}

export function ShellMobileMenuPanel({
  open,
  onClose,
  title,
  items,
  summary,
  footer,
  ariaLabel,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  items: readonly ShellNavItem[];
  summary?: ReactNode;
  footer?: ReactNode;
  ariaLabel: string;
}) {
  const path = usePathname();
  const groups = groupShellNav(items);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      className="max-h-[calc(100dvh-16px)]"
    >
      {summary && <div className="mb-4">{summary}</div>}
      <nav aria-label={ariaLabel} className="space-y-4">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-1 font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/48">
              {group.label}
            </p>
            <ul className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_0_rgba(14,33,26,0.02)]">
              {group.items.map((item) => {
                const active = isShellNavActive(path, item);
                return (
                  <li
                    key={item.href}
                    className="border-t border-line first:border-t-0"
                  >
                    <Link
                      href={item.href}
                      onClick={onClose}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-12 items-center gap-3 px-3.5 py-2.5 text-[14px] transition active:bg-green/[0.08]",
                        active
                          ? "bg-green/[0.09] font-semibold text-green"
                          : "text-ink hover:bg-ink/[0.025]"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono-num text-[10px] font-semibold",
                          active
                            ? "bg-green text-white"
                            : "bg-paper text-ink/55"
                        )}
                      >
                        {item.mono}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {active ? (
                        <span className="h-2 w-2 rounded-full bg-green" aria-hidden />
                      ) : (
                        <span className="font-mono-num text-xs text-ink/35" aria-hidden>
                          →
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      {footer && (
        <div className="mt-4 border-t border-line pb-[env(safe-area-inset-bottom)] pt-4">
          {footer}
        </div>
      )}
    </Sheet>
  );
}
