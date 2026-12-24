"use client";

import { PhoneInput } from "@/components/ui/PhoneInput";
import { toLocalPhone } from "@/lib/phone";

export function RecipientPicker({
  value,
  onChange,
  selfPhone,
  saved,
}: {
  value: string;
  onChange: (value: string) => void;
  selfPhone?: string;
  saved?: { id: string; label: string; phone: string | null }[];
}) {
  const localSelf = selfPhone ? toLocalPhone(selfPhone) : null;
  const buyingForSelf =
    Boolean(localSelf) && toLocalPhone(value) === localSelf;

  return (
    <div className="space-y-3">
      {localSelf && (
        <div
          className="segmented flex w-full sm:w-72"
          role="group"
          aria-label="Choose airtime or data recipient"
        >
          <button
            type="button"
            aria-pressed={buyingForSelf}
            data-haptic="tap"
            onClick={() => onChange(localSelf)}
          >
            My number
          </button>
          <button
            type="button"
            aria-pressed={!buyingForSelf}
            data-haptic="tap"
            onClick={() => {
              if (buyingForSelf) onChange("");
            }}
          >
            Someone else
          </button>
        </div>
      )}

      <PhoneInput
        label="Recipient number"
        value={value}
        onChange={onChange}
        placeholder="08012345678"
        hint={buyingForSelf ? "Your registered DataGrid number" : undefined}
        className="h-14! text-2xl! font-bold tracking-[-0.01em] placeholder:font-medium"
      />

      {saved && saved.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-semibold text-ink/65">Saved numbers</p>
          <div className="no-scrollbar flex snap-x gap-1.5 overflow-x-auto py-0.5">
            {saved.map((person) => {
              const active = Boolean(person.phone) && person.phone === value;
              return (
                <button
                  key={person.id}
                  type="button"
                  aria-pressed={active}
                  title={person.phone || undefined}
                  onClick={() => person.phone && onChange(person.phone)}
                  className="option-card pressable flex min-h-12 shrink-0 snap-start items-center gap-2.5 py-1.5 pl-1.5 pr-3.5 text-left"
                >
                  <span aria-hidden className="grid h-9 w-9 place-items-center rounded-[12px] bg-card text-[11px] font-bold text-ink">
                    {initials(person.label)}
                  </span>
                  <span className="min-w-0">
                    <span className="block max-w-32 truncate text-[13px] font-bold text-ink">
                      {person.label}
                    </span>
                    <span className="num block text-[11px] text-ink/65">{person.phone}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function initials(label: string) {
  const words = label.trim().split(/\s+/);
  if (/^\d/.test(words[0] || "")) return label.replace(/\D/g, "").slice(-2);
  return words.slice(0, 2).map((w) => w[0] || "").join("").toUpperCase();
}
