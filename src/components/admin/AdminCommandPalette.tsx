"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ADMIN_NAV } from "@/components/admin/admin-nav";
import { cn } from "@/lib/cn";

type CommandAction = {
  id: string;
  label: string;
  hint: string;
  href: string;
  group: string;
};

const QUICK_ROUTES: CommandAction[] = [
  ...ADMIN_NAV.map((item) => ({
    id: item.href,
    label: item.label,
    hint: item.href,
    href: item.href,
    group: item.group,
  })),
  {
    id: "/admin/wallets",
    label: "Wallet Adjustments & Approvals",
    hint: "Customers & Wallets",
    href: "/admin/wallets",
    group: "OPERATIONS",
  },
  {
    id: "/admin/gateways",
    label: "Payment Gateways (Monnify / Paystack)",
    hint: "Providers & Rails",
    href: "/admin/gateways",
    group: "INFRASTRUCTURE",
  },
  {
    id: "/admin/integrations",
    label: "System Health & Rails Status",
    hint: "Providers & Rails",
    href: "/admin/integrations",
    group: "INFRASTRUCTURE",
  },
  {
    id: "/admin/services",
    label: "Networks & Billers Catalog",
    hint: "Plans & Pricing",
    href: "/admin/services",
    group: "OPERATIONS",
  },
  {
    id: "/admin/audit",
    label: "Audit Trail & Staff Logs",
    hint: "Settings & Audit",
    href: "/admin/audit",
    group: "GOVERNANCE",
  },
];

/**
 * Native `<dialog>` quick command palette (`⌘K` / `Ctrl+K`) for the Admin ERP.
 * Provides instant navigation plus direct transaction-ref and phone lookups.
 */
export function AdminCommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss pointer bounds fallback for browsers without native `closedby="any"`.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };
    const onCloseEvent = () => {
      dialog.returnValue = "";
      setQuery("");
      setSelectedIndex(0);
      onClose();
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    dialog.addEventListener("close", onCloseEvent);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
      dialog.removeEventListener("close", onCloseEvent);
    };
  }, [onClose]);

  const trimmed = query.trim();

  const items = useMemo(() => {
    const q = trimmed.toLowerCase();
    const dynamic: CommandAction[] = [];

    if (trimmed.length >= 3) {
      dynamic.push({
        id: `tx-search:${trimmed}`,
        label: `Search transactions for "${trimmed}"`,
        hint: "Transactions ledger",
        href: `/admin/transactions?q=${encodeURIComponent(trimmed)}`,
        group: "SEARCH",
      });
      dynamic.push({
        id: `user-search:${trimmed}`,
        label: `Search customers for "${trimmed}"`,
        hint: "Customer directory",
        href: `/admin/users?q=${encodeURIComponent(trimmed)}`,
        group: "SEARCH",
      });
      if (/^dg[-_]/i.test(trimmed)) {
        dynamic.unshift({
          id: `tx-open:${trimmed}`,
          label: `Open order audit ${trimmed.toUpperCase()}`,
          hint: "Direct order receipt",
          href: `/admin/transactions/${encodeURIComponent(trimmed.toUpperCase())}`,
          group: "DIRECT",
        });
      }
    }

    const matched = q
      ? QUICK_ROUTES.filter(
          (r) =>
            r.label.toLowerCase().includes(q) ||
            r.hint.toLowerCase().includes(q) ||
            r.group.toLowerCase().includes(q)
        )
      : QUICK_ROUTES.slice(0, 8);

    return [...dynamic, ...matched];
  }, [trimmed]);

  const activate = useCallback(
    (item: CommandAction) => {
      onClose();
      router.push(item.href);
    },
    [onClose, router]
  );

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="erp-cmd-title"
      className="mx-auto mb-auto mt-[max(1rem,env(safe-area-inset-top))] w-[min(calc(100vw-24px),640px)] overflow-hidden rounded-2xl border border-line bg-white p-0 text-ink shadow-[0_32px_90px_-24px_rgba(4,24,16,0.45)] sm:mt-[12vh]"
    >
      <h1 id="erp-cmd-title" className="sr-only">
        Admin quick command search
      </h1>

      <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-2.5 sm:px-4 sm:py-3">
        <svg
          className="h-4 w-4 shrink-0 text-ink/40"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="m20 20-3.5-3.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setSelectedIndex((i) => Math.min(items.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSelectedIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter" && items[selectedIndex]) {
              e.preventDefault();
              activate(items[selectedIndex]);
            }
          }}
          placeholder="Jump to workspace, order ref (DG-…), or phone number…"
          className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink/40 sm:text-sm"
        />
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="font-mono-num min-h-8 shrink-0 rounded-lg border border-line bg-paper px-2.5 py-1 text-[11px] font-semibold text-ink/60 hover:text-ink"
        >
          ESC
        </button>
      </div>

      <ul className="max-h-[min(55dvh,440px)] overflow-y-auto p-2">
        {items.length === 0 ? (
          <li className="px-3 py-8 text-center text-xs text-ink/45 sm:text-sm">
            No matching workspace or action.
          </li>
        ) : (
          items.map((item, idx) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => activate(item)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                  idx === selectedIndex
                    ? "bg-green/[0.09] text-[#082c1f]"
                    : "text-ink/80 hover:bg-paper"
                )}
              >
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold lg:text-sm">
                    {item.label}
                  </p>
                  <p className="font-mono-num truncate text-[11px] text-ink/50 lg:text-xs">
                    {item.hint}
                  </p>
                </div>
                <span className="font-mono-num shrink-0 rounded-md bg-ink/[0.05] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink/55 lg:text-[11px]">
                  {item.group}
                </span>
              </button>
            </li>
          ))
        )}
      </ul>
    </dialog>
  );
}
