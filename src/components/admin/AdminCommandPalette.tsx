"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ADMIN_NAV } from "@/components/admin/admin-nav";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

type CommandAction = {
  id: string;
  label: string;
  hint: string;
  href: string;
  group: string;
  /** Other words that find it. */
  keywords?: string;
};

const GROUP_LABELS = {
  CORE: "Main",
  OPERATIONS: "Operations",
  INFRASTRUCTURE: "Infrastructure",
  GOVERNANCE: "Administration",
} as const;

const QUICK_ROUTES: CommandAction[] = [
  ...ADMIN_NAV.map((item) => ({
    id: item.href,
    label: item.label,
    hint: "Go to page",
    href: item.href,
    keywords:
      item.href === "/admin/rates"
        ? "networks billers plans pricing airtime data cable electricity exam identity on or off"
        : undefined,
    group: GROUP_LABELS[item.group],
  })),
  {
    id: "/admin/wallets",
    label: "Wallet adjustments and approvals",
    hint: "Customers and wallets",
    href: "/admin/wallets",
    group: "Operations",
  },
  {
    id: "/admin/gateways",
    label: "Payment gateways (Monnify / Paystack)",
    hint: "Providers",
    href: "/admin/gateways",
    group: "Infrastructure",
  },
  {
    id: "/admin/integrations",
    label: "System health and provider status",
    hint: "Providers",
    href: "/admin/integrations",
    group: "Infrastructure",
  },
  {
    id: "/admin/audit",
    label: "Audit trail and staff logs",
    hint: "Settings and audit",
    href: "/admin/audit",
    group: "Administration",
  },
  {
    id: "/admin/team",
    label: "Admins and password",
    hint: "Settings and audit",
    href: "/admin/team",
    group: "Administration",
  },
];

/**
 * Native `<dialog>` quick command palette (`⌘K` / `Ctrl+K`) for the admin console.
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
        hint: "Transactions",
        href: `/admin/transactions?q=${encodeURIComponent(trimmed)}`,
        group: "Search",
      });
      dynamic.push({
        id: `user-search:${trimmed}`,
        label: `Search customers for "${trimmed}"`,
        hint: "Customers",
        href: `/admin/users?q=${encodeURIComponent(trimmed)}`,
        group: "Search",
      });
      if (/^ip[-_]/i.test(trimmed)) {
        dynamic.unshift({
          id: `tx-open:${trimmed}`,
          label: `Open order ${trimmed.toUpperCase()}`,
          hint: "Order receipt",
          href: `/admin/transactions/${encodeURIComponent(trimmed.toUpperCase())}`,
          group: "Open",
        });
      }
    }

    const matched = q
      ? QUICK_ROUTES.filter(
          (r) =>
            r.label.toLowerCase().includes(q) ||
            r.hint.toLowerCase().includes(q) ||
            r.group.toLowerCase().includes(q) ||
            r.keywords?.includes(q)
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
      aria-labelledby="admin-cmd-title"
      className="mx-auto mb-auto mt-[max(1rem,env(safe-area-inset-top))] w-[min(calc(100vw-24px),600px)] overflow-hidden rounded-card border border-line bg-card p-0 text-ink shadow-lift sm:mt-[12vh]"
    >
      <h1 id="admin-cmd-title" className="sr-only">
        Admin quick command search
      </h1>

      <div className="flex items-center gap-2.5 border-b border-line px-3 py-2 sm:px-4">
        <Icon name="search" size={18} className="shrink-0 text-ink/60" />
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
          aria-label="Search pages, order references or phone numbers"
          placeholder="Page, order ref (DG-…) or phone number"
          className="h-11 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink/45 sm:text-sm [&::-webkit-search-cancel-button]:appearance-none"
        />
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close search"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink/60 hover:bg-well hover:text-ink lg:h-8 lg:w-auto lg:border lg:border-line lg:px-2.5 lg:text-[11px] lg:font-semibold"
        >
          <Icon name="x" size={18} className="lg:hidden" />
          <span className="hidden lg:inline">Esc</span>
        </button>
      </div>

      <ul className="max-h-[min(55dvh,440px)] overflow-y-auto p-2">
        {items.length === 0 ? (
          <li className="px-3 py-8 text-center text-[13px] text-ink/60">
            Nothing matches. Type at least 3 characters to search orders and customers.
          </li>
        ) : (
          items.map((item, idx) => {
            const selected = idx === selectedIndex;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => activate(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  aria-current={selected ? "true" : undefined}
                  className={cn(
                    "flex min-h-12 w-full items-center gap-3 rounded-control px-2.5 py-2 text-left transition-colors",
                    selected ? "bg-brand-soft" : "hover:bg-well"
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "grid h-9 w-9 shrink-0 place-items-center rounded-[10px]",
                      selected ? "bg-card text-brand" : "bg-well text-ink"
                    )}
                  >
                    <Icon
                      name={item.group === "Search" ? "search" : item.group === "Open" ? "receipt" : "arrow-right"}
                      size={17}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-sm font-semibold", selected ? "text-brand-hover" : "text-ink")}>
                      {item.label}
                    </span>
                    <span className="block truncate text-xs text-ink/60">{item.hint}</span>
                  </span>
                  <span className="shrink-0 text-xs text-ink/60">{item.group}</span>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </dialog>
  );
}
