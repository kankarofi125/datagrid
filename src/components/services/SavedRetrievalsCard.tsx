"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatNigeriaDateTime } from "@/lib/time";

export type SavedRetrievalSummary = {
  id: string;
  orderRef: string;
  serviceCode: string;
  serviceName: string;
  maskedIdentifier: string;
  subjectName: string | null;
  reference: string | null;
  verified: boolean;
  sandboxMode: boolean;
  supportsPremium: boolean;
  amountPaid: number;
  createdAt: string;
};

const REGISTRY_TAG: Record<string, string> = {
  NIN_VERIFY: "NIMC",
  NIN_PHONE: "NIMC",
  BVN_VERIFY: "NIBSS",
  NIN_TIN: "FIRS",
  CAC_CHECK: "CAC",
  VEHICLE_PLATE: "FRSC",
};

const SHORT_LABEL: Record<string, string> = {
  NIN_VERIFY: "NIN",
  NIN_PHONE: "NIN Phone",
  BVN_VERIFY: "BVN",
  NIN_TIN: "TIN",
  CAC_CHECK: "CAC",
  VEHICLE_PLATE: "Vehicle",
};

export function SavedRetrievalsCard({
  items,
  openingRef,
  onOpen,
  onDelete,
  error,
  compact = false,
}: {
  items: SavedRetrievalSummary[];
  openingRef: string | null;
  onOpen: (orderRef: string) => void;
  onDelete: (orderRef: string) => void;
  error?: string | null;
  compact?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [confirmDeleteRef, setConfirmDeleteRef] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        (item.subjectName || "").toLowerCase().includes(q) ||
        item.serviceName.toLowerCase().includes(q) ||
        item.maskedIdentifier.toLowerCase().includes(q) ||
        item.orderRef.toLowerCase().includes(q) ||
        (SHORT_LABEL[item.serviceCode] || "").toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <section
      aria-label="Saved identity retrievals"
      className={cn(
        "rounded-[24px] border border-ink/[0.08] bg-white shadow-[0_14px_34px_-22px_rgba(6,28,20,0.2)]",
        compact ? "p-4 sm:p-5" : "p-6"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2
              className={cn(
                "font-bold tracking-[-0.02em] text-ink",
                compact ? "text-[15.5px]" : "text-[17px]"
              )}
            >
              Saved Retrievals
            </h2>
            <span className="font-mono-num rounded-full bg-green/10 px-2 py-0.5 text-[10.5px] font-bold text-green">
              {items.length}
            </span>
          </div>
          <p className="mt-0.5 text-[11.5px] text-ink/52">
            Reopen, print, or save any past slip anytime — no extra charge.
          </p>
        </div>

        {items.length > 3 && (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or ref…"
            aria-label="Search saved retrievals"
            className="h-9 w-full rounded-xl border border-ink/[0.11] bg-[#faf9f6] px-3 text-xs text-ink outline-none transition placeholder:text-ink/38 focus:border-green focus:bg-white sm:w-52"
          />
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-danger/25 bg-danger/[0.06] px-3 py-2 text-xs font-medium text-danger"
        >
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <div className="mt-3.5 flex items-center gap-3 rounded-2xl border border-dashed border-ink/[0.11] bg-[#faf9f6] px-3.5 py-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-green/10 text-green">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </span>
          <p className="text-xs leading-relaxed text-ink/58">
            Paid NIN, BVN, TIN, CAC &amp; Vehicle slips are saved here
            automatically so you can reprint or re-download anytime without
            paying again.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="mt-4 py-3 text-center text-xs text-ink/50">
          No saved retrievals match &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : (
        <ul className="mt-3.5 divide-y divide-ink/[0.06] overflow-hidden rounded-2xl border border-ink/[0.08] bg-[#fcfbf9]">
          {filtered.map((item) => {
            const busy = openingRef === item.orderRef;
            const confirming = confirmDeleteRef === item.orderRef;
            const reg = REGISTRY_TAG[item.serviceCode] || "ID";
            const short = SHORT_LABEL[item.serviceCode] || item.serviceName;

            return (
              <li
                key={item.orderRef}
                className="flex items-center justify-between gap-2.5 px-3 py-2.5 transition hover:bg-white sm:px-3.5"
              >
                <button
                  type="button"
                  disabled={Boolean(openingRef)}
                  onClick={() => onOpen(item.orderRef)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:opacity-60"
                >
                  <span className="font-mono-num grid h-9 w-11 shrink-0 place-items-center rounded-xl border border-green/20 bg-green/[0.08] text-[9.5px] font-bold tracking-wider text-green">
                    {reg}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[13px] font-bold text-ink">
                        {item.subjectName || item.serviceName}
                      </p>
                      {item.sandboxMode && (
                        <span className="font-mono-num shrink-0 rounded bg-amber-100 px-1.5 py-0.2 text-[8.5px] font-bold uppercase text-amber-800">
                          Test
                        </span>
                      )}
                    </div>
                    <p className="font-mono-num mt-0.5 truncate text-[10.5px] text-ink/52">
                      {short} · {item.maskedIdentifier} ·{" "}
                      {formatNigeriaDateTime(item.createdAt)}
                    </p>
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={Boolean(openingRef)}
                    onClick={() => onOpen(item.orderRef)}
                    className="pressable inline-flex h-8 items-center gap-1 rounded-full border border-green/25 bg-green/[0.08] px-2.5 text-[11px] font-semibold text-green transition hover:bg-green hover:text-white disabled:opacity-50"
                  >
                    <span>{busy ? "Opening…" : "Open"}</span>
                  </button>

                  {confirming ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteRef(null);
                        onDelete(item.orderRef);
                      }}
                      onBlur={() => setConfirmDeleteRef(null)}
                      className="pressable inline-flex h-8 items-center rounded-full border border-danger/35 bg-danger/10 px-2.5 text-[10.5px] font-bold text-danger"
                    >
                      Remove?
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Remove ${item.subjectName || item.serviceName} from saved history`}
                      onClick={() => setConfirmDeleteRef(item.orderRef)}
                      className="pressable grid h-8 w-8 place-items-center rounded-full border border-ink/[0.08] bg-white text-ink/42 transition hover:border-danger/30 hover:text-danger"
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden
                      >
                        <path
                          d="M4.5 4.5l7 7M11.5 4.5l-7 7"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
