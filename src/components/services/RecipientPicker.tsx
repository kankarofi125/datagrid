"use client";

import { PhoneInput } from "@/components/ui/PhoneInput";
import { cn } from "@/lib/cn";
import { NETWORK_LABELS, toLocalPhone, type NetworkCode } from "@/lib/phone";

export const NETWORK_DOT: Record<NetworkCode, string> = {
  MTN: "bg-mtn",
  GLO: "bg-glo",
  AIRTEL: "bg-airtel",
  NINEMOBILE: "bg-ninemobile",
};

export function RecipientPicker({
  value,
  onChange,
  selfPhone,
  network,
  saved,
}: {
  value: string;
  onChange: (value: string) => void;
  selfPhone?: string;
  network?: NetworkCode | null;
  saved?: { id: string; label: string; phone: string | null }[];
}) {
  const localSelf = selfPhone ? toLocalPhone(selfPhone) : null;
  const buyingForSelf =
    Boolean(localSelf) && toLocalPhone(value) === localSelf;

  return (
    <div className="space-y-4">
      {localSelf && (
        <div
          className="segmented flex w-full"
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

      <div className="relative">
        <PhoneInput
          label="Recipient number"
          value={value}
          onChange={onChange}
          placeholder="08012345678"
          hint={buyingForSelf ? "Your registered DataGrid number" : undefined}
          className={cn(network && "pr-28")}
        />
        {network && (
          <span className="pointer-events-none absolute right-2.5 top-[1.625rem] flex h-12 items-center">
            <span key={network} className="pop inline-flex items-center gap-1.5 rounded-full border border-line bg-well px-2.5 py-1 text-xs font-semibold text-ink">
              <span className={cn("h-2 w-2 rounded-full", NETWORK_DOT[network])} />
              {NETWORK_LABELS[network]}
            </span>
          </span>
        )}
      </div>

      {saved && saved.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-ink/65">Saved numbers</p>
          <div className="no-scrollbar -mx-1 flex snap-x gap-2 overflow-x-auto px-1 py-0.5">
            {saved.map((person) => {
              const active = Boolean(person.phone) && person.phone === value;
              return (
                <button
                  key={person.id}
                  type="button"
                  aria-pressed={active}
                  title={person.phone || undefined}
                  onClick={() => person.phone && onChange(person.phone)}
                  className="option-card pressable flex min-h-12 shrink-0 snap-start items-center gap-2 py-1.5 pl-2 pr-3.5 text-left"
                >
                  <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-forest text-[11px] font-semibold text-white">
                    {initials(person.label)}
                  </span>
                  <span className="min-w-0">
                    <span className="block max-w-32 truncate text-xs font-semibold text-ink">
                      {person.label}
                    </span>
                    <span className="num block text-[11px] text-ink/60">{person.phone}</span>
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
