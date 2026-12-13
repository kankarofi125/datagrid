"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Sheet } from "@/components/ui/Sheet";

export type PickerOption = {
  value: string;
  label: string;
  /** Secondary line, e.g. type · validity. Matched by search. */
  meta?: string;
  /** Right-aligned accent text, e.g. price. */
  price?: string;
};

type Props = {
  label?: string;
  hint?: string;
  error?: string;
  value: string;
  placeholder?: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Show search box. Defaults to true when options exceed 6. */
  searchable?: boolean;
};

/**
 * Branded dropdown — closed field matches Input styling, opened menu renders
 * inside an accessible Sheet with keyboard navigation and instant search.
 */
export function Picker({
  label,
  hint,
  error,
  value,
  placeholder = "Select…",
  options,
  onChange,
  disabled,
  searchable,
  className,
}: Props & { className?: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef(new Map<string, HTMLButtonElement>());
  const listId = useId().replace(/:/g, "");
  const labelId = label ? `${listId}-label` : undefined;
  const msgId = error || hint ? `${listId}-msg` : undefined;

  const showSearch = searchable ?? options.length > 6;
  const selected = options.find((o) => o.value === value) || null;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.meta || "").toLowerCase().includes(q) ||
        (o.price || "").toLowerCase().includes(q)
    );
  }, [options, query]);

  function openPicker() {
    if (disabled) return;
    setQuery("");
    setActive(() => {
      const i = options.findIndex((o) => o.value === value);
      return i >= 0 ? i : 0;
    });
    setOpen(true);
  }

  function closePicker(refocus = true) {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  }

  function choose(v: string) {
    onChange(v);
    setOpen(false);
    buttonRef.current?.focus();
  }

  useEffect(() => {
    if (!open || !showSearch) return;
    if (window.matchMedia("(pointer: fine)").matches) {
      document.getElementById(`${listId}-search`)?.focus();
    }
  }, [open, showSearch, listId]);

  useEffect(() => {
    if (!open) return;
    const current = visible[active];
    if (current) {
      optionRefs.current.get(current.value)?.scrollIntoView({ block: "nearest" });
    }
  }, [open, active, visible]);

  function onListKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, visible.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      const current = visible[active];
      if (current) {
        e.preventDefault();
        choose(current.value);
      }
    }
  }

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <span
          id={labelId}
          className="font-mono-num flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-ink/75 sm:text-[11px]"
        >
          <span
            className="inline-block h-3 w-0.5 rounded-full bg-green"
            aria-hidden
          />
          {label}
        </span>
      )}
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelId}
        aria-describedby={msgId}
        onClick={openPicker}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openPicker();
          }
        }}
        className={cn(
          "flex h-12 w-full items-center justify-between gap-2 rounded-xl border border-line bg-white py-3 pl-3.5 pr-2.5 text-left shadow-[0_1px_0_rgba(14,33,26,.02)] transition-[border-color,box-shadow] duration-150",
          "hover:border-ink/25 outline-none ring-0 focus:border-green focus:outline-none focus:ring-2 focus:ring-green/15",
          !selected && "text-ink/45",
          selected && "font-semibold text-ink",
          error && "border-danger",
          "disabled:opacity-50"
        )}
      >
        <span className="font-mono-num min-w-0 flex-1 truncate text-[15px] tracking-wide sm:text-base">
          {selected ? selected.label : placeholder}
        </span>
        {selected?.price && (
          <span className="font-mono-num shrink-0 text-xs font-semibold text-green tabular-nums">
            {selected.price}
          </span>
        )}
        <span
          aria-hidden
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-green/10"
        >
          <svg className="h-3.5 w-3.5 text-green" viewBox="0 0 16 16" fill="none">
            <path
              d="M4 6l4 4 4-4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>
      {error ? (
        <p id={msgId} className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="font-mono-num text-[11px] text-ink/55">
          {hint}
        </p>
      ) : null}

      <Sheet
        open={open}
        onClose={() => closePicker(true)}
        title={label || "Choose"}
      >
        {showSearch && (
          <div className="sticky top-0 z-10 bg-paper pb-3 pt-0.5">
            <div className="relative">
              <svg
                viewBox="0 0 20 20"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40"
                fill="none"
                aria-hidden
              >
                <circle
                  cx="9"
                  cy="9"
                  r="5.5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                />
                <path
                  d="m13.5 13.5 3.5 3.5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </svg>
              <input
                id={`${listId}-search`}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onListKeyDown}
                placeholder="Search plans, size, or price…"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-20 text-base text-ink outline-none placeholder:text-ink/35 focus:border-green focus:ring-2 focus:ring-green/15"
              />
              <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setActive(0);
                    }}
                    aria-label="Clear search"
                    className="rounded-md bg-ink/[0.06] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-ink/60 hover:bg-ink/10 hover:text-ink"
                  >
                    Clear
                  </button>
                )}
                <span className="font-mono-num text-[10px] text-ink/40 tabular-nums">
                  {visible.length}
                </span>
              </div>
            </div>
          </div>
        )}
        <div
          role="listbox"
          aria-label={label || "Options"}
          onKeyDown={onListKeyDown}
          className="space-y-2"
        >
          {visible.map((o, i) => {
            const isSelected = o.value === value;
            const isActive = i === active;
            return (
              <button
                key={o.value}
                ref={(el) => {
                  if (el) optionRefs.current.set(o.value, el);
                  else optionRefs.current.delete(o.value);
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => choose(o.value)}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  "pressable flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition",
                  isSelected
                    ? "border-green bg-green/[0.065] shadow-[0_6px_18px_-14px_rgba(22,134,83,.7)]"
                    : isActive
                      ? "border-green/55 bg-white shadow-sm"
                      : "border-line bg-white hover:border-green/35"
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-semibold text-ink">
                    {isSelected && (
                      <svg
                        className="h-4 w-4 shrink-0 text-green"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden
                      >
                        <path
                          d="M3 8.5l3.5 3.5L13 4.5"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                    <span className="truncate">{o.label}</span>
                  </span>
                  {o.meta && (
                    <span className="font-mono-num mt-0.5 block truncate text-[11px] text-ink/55">
                      {o.meta}
                    </span>
                  )}
                </span>
                {o.price && (
                  <span className="font-mono-num shrink-0 text-[15px] font-semibold text-green tabular-nums">
                    {o.price}
                  </span>
                )}
              </button>
            );
          })}
          {visible.length === 0 && (
            <div className="rounded-xl border border-dashed border-line bg-white/60 py-8 text-center">
              <p className="text-sm font-medium text-ink/65">
                No matches for &ldquo;{query}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="mt-2 font-mono-num text-xs font-semibold text-green hover:underline"
              >
                Reset search
              </button>
            </div>
          )}
        </div>
      </Sheet>
    </div>
  );
}
