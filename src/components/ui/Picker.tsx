"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Sheet } from "@/components/ui/Sheet";
import { FIELD_CONTROL_CLASS, FIELD_ERROR_CLASS, FIELD_LABEL_CLASS, FieldMessage } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";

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
  // Rows arrive on opening only, not as a search filters them.
  const [searched, setSearched] = useState(false);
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
    setSearched(false);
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
        <span id={labelId} className={FIELD_LABEL_CLASS}>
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
          "flex h-12 w-full items-center justify-between gap-2 rounded-control py-3 pl-3.5 pr-3 text-left",
          FIELD_CONTROL_CLASS,
          !selected && "text-ink/45",
          selected && "font-medium",
          error && FIELD_ERROR_CLASS
        )}
      >
        <span className="num min-w-0 flex-1 truncate text-base">
          {selected ? selected.label : placeholder}
        </span>
        {selected?.price && (
          <span className="num shrink-0 text-sm font-semibold text-ink">
            {selected.price}
          </span>
        )}
        <Icon name="chevron-down" size={18} className="text-ink/60" />
      </button>
      <FieldMessage id={msgId} error={error} hint={hint} />

      <Sheet
        open={open}
        onClose={() => closePicker(true)}
        title={label || "Choose"}
      >
        {showSearch && (
          <div className="sticky top-0 z-10 bg-card pb-3 pt-0.5">
            <div className="relative">
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/45"
              />
              <input
                id={`${listId}-search`}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearched(true);
                  setActive(0);
                }}
                onKeyDown={onListKeyDown}
                placeholder="Search plans, size, or price…"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className={cn("h-11 w-full rounded-control pl-10 pr-24 text-base placeholder:text-ink/40", FIELD_CONTROL_CLASS)}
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
                    className="min-h-8 rounded-lg bg-well px-2 text-xs font-semibold text-ink/70 hover:text-ink"
                  >
                    Clear
                  </button>
                )}
                <span className="num text-xs text-ink/60">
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
          className={cn("space-y-2", !searched && "rise-group")}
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
                  "option-card pressable flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left",
                  isActive && !isSelected && "border-line-strong bg-well"
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-semibold text-ink">
                    {isSelected && (
                      <Icon name="check" size={16} className="text-brand" />
                    )}
                    <span className="truncate">{o.label}</span>
                  </span>
                  {o.meta && (
                    <span className="num mt-0.5 block truncate text-xs text-ink/65">
                      {o.meta}
                    </span>
                  )}
                </span>
                {o.price && (
                  <span className="num shrink-0 text-[15px] font-semibold text-ink">
                    {o.price}
                  </span>
                )}
              </button>
            );
          })}
          {visible.length === 0 && (
            <div className="rounded-control bg-well py-8 text-center">
              <p className="text-sm font-medium text-ink/65">
                No matches for &ldquo;{query}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="mt-2 min-h-9 text-[13px] font-semibold text-brand hover:underline"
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
