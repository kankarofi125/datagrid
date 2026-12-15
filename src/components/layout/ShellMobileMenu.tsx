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
            <ul className="overflow-hidden rounded-[20px] border border-ink/[0.08] bg-white shadow-[0_1px_2px_rgba(6,28,20,0.03)]">
              {group.items.map((item) => {
                const active = isShellNavActive(path, item);
                return (
                  <li
                    key={item.href}
                    className="border-t border-ink/[0.07] first:border-t-0"
                  >
                    <Link
                      href={item.href}
                      onClick={onClose}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-[48px] items-center gap-3 px-4 py-2.5 text-[14px] transition active:bg-green/[0.08]",
                        active
                          ? "bg-green/[0.08] font-semibold text-green"
                          : "font-medium text-ink hover:bg-[#f5f4ef]/70"
                      )}
                    >
                      <span
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          active ? "bg-green" : "bg-ink/20"
                        )}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {active ? (
                        <span className="rounded-full bg-green/12 px-2 py-0.5 text-[10px] font-semibold text-green">
                          Here
                        </span>
                      ) : (
                        <span className="text-xs text-ink/32" aria-hidden>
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
