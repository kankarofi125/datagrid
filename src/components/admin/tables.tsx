"use client";

import { useId, useLayoutEffect, useRef, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { EmptyState, FIELD_SEARCH_CLASS } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

/*
 * Shared presentational pieces for the admin list and settings pages.
 * SearchForm · FilterBar · ChipFilter · Notice · LoadError · Switch · Fact ·
 * TableSkeleton · PageSkeleton · ConfirmDialog · TABLE_SCROLL
 */

/** Search box with its button. Submits on Enter. */
export function SearchForm({
  value,
  onChange,
  onSearch,
  label,
  placeholder,
  pending,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onSearch?: () => void;
  label: string;
  placeholder: string;
  pending?: boolean;
  className?: string;
}) {
  return (
    <form
      role="search"
      className={cn("flex min-w-0 gap-1.5", className)}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSearch?.();
      }}
    >
      <div className="relative min-w-0 flex-1">
        <Icon
          name="search"
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink/65"
        />
        <input
          type="search"
          name="search"
          aria-label={label}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          enterKeyHint="search"
          autoComplete="off"
          className={cn(FIELD_SEARCH_CLASS, "pl-9!")}
        />
      </div>
      {onSearch ? (
        <Button type="submit" variant="secondary" size="sm" className="h-11 lg:h-10" disabled={pending}>
          {pending ? "Searching…" : "Search"}
        </Button>
      ) : null}
    </form>
  );
}

/** Scrollable row of filter chips. */
export function ChipFilter<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: ReactNode; count?: number }[];
  label: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("no-scrollbar flex max-w-full gap-1.5 overflow-x-auto", className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="chip text-[13px] max-lg:min-h-11"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count != null ? <span className="num text-[13px] font-extrabold">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Result of an action. Renders nothing when empty. */
export function Notice({
  tone,
  children,
  className,
}: {
  tone: "success" | "danger" | "warning" | "info";
  children: ReactNode;
  className?: string;
}) {
  if (!children) return null;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "rise [--i:0]! flex items-start gap-2 rounded-control px-3.5 py-2.5 text-[13px] font-medium",
        tone === "success" && "bg-success-soft text-success",
        tone === "danger" && "bg-danger-soft text-danger",
        tone === "warning" && "bg-warning-soft text-warning",
        tone === "info" && "bg-info-soft text-info",
        className
      )}
    >
      <Icon
        name={tone === "success" ? "check-circle" : tone === "info" ? "info" : "alert"}
        size={16}
        className="mt-0.5 shrink-0"
      />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

/** Failed request inside a results area, keeping the page header and filters. */
export function LoadError({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="surface">
      <EmptyState
        icon="alert"
        title={title}
        message={message}
        action={<Button onClick={onRetry}>Try again</Button>}
      />
    </div>
  );
}

/** On/off control with a 44px hit area. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
  showState = false,
}: {
  checked: boolean;
  onChange: () => void;
  /** Accessible name, e.g. "Paystack gateway". */
  label: string;
  disabled?: boolean;
  /** Show "On" / "Off" next to the track. */
  showState?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="group inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span
        aria-hidden
        className={cn(
          "relative h-6 w-10 rounded-[8px] transition-colors",
          checked ? "bg-success" : "bg-line-strong"
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 top-0.5 h-5 w-5 rounded-[6px] bg-paper transition-transform",
            checked && "translate-x-4"
          )}
        />
      </span>
      {showState ? (
        <span aria-hidden className="w-6 text-left text-xs font-semibold text-ink/72">
          {checked ? "On" : "Off"}
        </span>
      ) : null}
    </button>
  );
}

/** Label over value. Use inside a <dl>. */
export function Fact({
  label,
  value,
  num = false,
  className,
}: {
  label: string;
  value: ReactNode;
  num?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs text-ink/65">{label}</dt>
      <dd className={cn("mt-0.5 break-words text-[13px] font-medium text-ink", num && "num")}>
        {value}
      </dd>
    </div>
  );
}

/** Rows tight enough for a 1366px laptop. */
export const TABLE_DENSE =
  "[&_.data-table_th]:h-9 [&_.data-table_th]:px-3 [&_.data-table_td]:h-11 [&_.data-table_td]:px-3 [&_.data-table_td]:py-1.5";

/** Max-height scroll area with a header row that stays put. */
export const TABLE_SCROLL =
  "overflow-auto lg:max-h-[calc(100dvh-13rem)] [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-card " +
  TABLE_DENSE;

/** The one tile that holds a list page's search, selects and chips. */
export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("surface flex min-w-0 flex-col gap-2 p-2.5 lg:p-3", className)}>{children}</div>;
}

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="surface animate-none! overflow-hidden" aria-busy="true">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex h-14 items-center gap-3 border-b border-line px-3.5 last:border-0 xl:h-[3.0625rem]">
          <Skeleton className="h-9 w-9 shrink-0 rounded-[11px] xl:h-7 xl:w-7" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3 w-2/5" />
            <Skeleton className="h-2.5 w-1/4" />
          </div>
          <Skeleton className="h-3 w-16" />
          <Skeleton className="hidden h-6 w-20 sm:block" />
        </div>
      ))}
    </div>
  );
}

/** Route-level placeholder of a list page: the filter tile, then the rows. */
export function PageSkeleton({ rows, chips = false }: { rows?: number; chips?: boolean }) {
  return (
    <div className="space-y-gutter" aria-busy="true" aria-label="Loading page">
      <div className="surface space-y-2 p-2.5 lg:p-3">
        <Skeleton className="h-11 w-full rounded-control lg:h-10 lg:max-w-md" />
        {chips ? <Skeleton className="h-11 w-full max-w-lg rounded-control lg:h-[2.375rem]" /> : null}
      </div>
      <TableSkeleton rows={rows} />
    </div>
  );
}

export type ConfirmRequest = {
  title: string;
  /** Who or what is affected, and what will happen. */
  message: ReactNode;
  confirmLabel: string;
  /** "danger" for suspend, demote and reject. */
  tone?: "primary" | "danger";
  onConfirm: () => void;
};

/** "Are you sure?" step. Renders nothing while `request` is null. */
export function ConfirmDialog({
  request,
  onClose,
}: {
  request: ConfirmRequest | null;
  onClose: () => void;
}) {
  if (!request) return null;
  return <ConfirmPanel request={request} onClose={onClose} />;
}

/**
 * A native modal dialog, so it stacks above the customer panel (also a native
 * dialog). Portalled to <body> to keep its clicks out of that panel's
 * click-outside handling.
 */
function ConfirmPanel({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const messageId = useId();

  // Layout effect: close() must run while the dialog is still in the document,
  // or focus does not return to the button that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // Keep Esc and Tab away from a Sheet listening on the document underneath.
    const contain = (event: KeyboardEvent) => event.stopPropagation();
    dialog.addEventListener("keydown", contain);
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLButtonElement>("[data-cancel]")?.focus();
    return () => {
      dialog.removeEventListener("keydown", contain);
      if (dialog.open) dialog.close();
    };
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="modal-animated float-card m-auto w-[min(92vw,26rem)] p-5 text-ink"
    >
      <h2 id={titleId} className="text-lg font-bold tracking-[-0.02em] text-ink">
        {request.title}
      </h2>
      <div id={messageId} className="mt-2 break-words text-sm leading-relaxed text-ink/72">
        {request.message}
      </div>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button data-cancel variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant={request.tone === "danger" ? "danger" : "primary"}
          onClick={() => {
            onClose();
            request.onConfirm();
          }}
        >
          {request.confirmLabel}
        </Button>
      </div>
    </dialog>,
    document.body
  );
}
