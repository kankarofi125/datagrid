"use client";

import { useMemo, useState } from "react";
import { IDENTITY_META } from "@/components/services/identity-meta";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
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

export function SavedRetrievalsCard({
  items,
  openingRef,
  onOpen,
  onDelete,
  error,
}: {
  items: SavedRetrievalSummary[];
  openingRef: string | null;
  onOpen: (orderRef: string) => void;
  onDelete: (orderRef: string) => void;
  error?: string | null;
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
        (IDENTITY_META[item.serviceCode]?.short || "").toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <section
      aria-label="Saved identity retrievals"
      className="surface overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink lg:text-base">
            Saved results{" "}
            <span className="num text-ink/60">({items.length})</span>
          </h2>
          <p className="mt-0.5 text-xs text-ink/65">
            Reopen, print or save past results at no extra charge.
          </p>
        </div>
        {items.length > 3 && (
          <Input
            type="search"
            fieldSize="sm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or reference"
            aria-label="Search saved retrievals"
            wrapperClassName="w-full sm:w-60"
          />
        )}
      </div>

      {error && (
        <p role="alert" className="mx-4 mb-3 flex items-center gap-2 rounded-control bg-danger-soft px-3 py-2.5 text-[13px] text-danger sm:mx-5">
          <Icon name="alert" size={15} />
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 border-t border-line px-4 py-8 text-center">
          <span className="icon-tile">
            <Icon name="id-card" />
          </span>
          <p className="max-w-sm text-sm text-ink/65">
            Paid NIN, BVN, TIN, CAC and vehicle results are saved here automatically.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="border-t border-line px-4 py-6 text-center text-sm text-ink/65">
          No saved results match &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : (
        <ul className="border-t border-line">
          {filtered.map((item) => {
            const busy = openingRef === item.orderRef;
            const confirming = confirmDeleteRef === item.orderRef;
            const meta = IDENTITY_META[item.serviceCode];
            const short = meta?.short || item.serviceName;

            return (
              <li key={item.orderRef}>
                <div className="list-row px-4 sm:px-5">
                  <button
                    type="button"
                    disabled={Boolean(openingRef)}
                    onClick={() => onOpen(item.orderRef)}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-60"
                  >
                    <span className="icon-tile">
                      <Icon name={meta?.icon || "id-card"} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-ink">
                          {item.subjectName || item.serviceName}
                        </span>
                        {item.sandboxMode && (
                          <span className="shrink-0 rounded-full bg-warning-soft px-2 text-[11px] font-semibold text-warning">
                            Test
                          </span>
                        )}
                      </span>
                      <span className="num block truncate text-xs text-ink/65">
                        {short} · {item.maskedIdentifier}
                      </span>
                      <span className="num block truncate text-[11px] text-ink/60">
                        {formatNigeriaDateTime(item.createdAt)}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(openingRef)}
                    onClick={() => onOpen(item.orderRef)}
                    className="pressable hidden h-9 shrink-0 rounded-control bg-well px-3 text-[13px] font-semibold text-ink hover:bg-info-soft disabled:opacity-50 sm:block"
                  >
                    {busy ? "Opening…" : "Open"}
                  </button>

                  {confirming ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteRef(null);
                        onDelete(item.orderRef);
                      }}
                      onBlur={() => setConfirmDeleteRef(null)}
                      className="pressable h-11 shrink-0 rounded-control border border-danger/45 bg-danger-soft px-3 text-xs font-semibold text-danger"
                    >
                      Remove?
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Remove ${item.subjectName || item.serviceName} from saved history`}
                      onClick={() => setConfirmDeleteRef(item.orderRef)}
                      className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink/60 hover:bg-danger-soft hover:text-danger"
                    >
                      <Icon name="trash" size={17} />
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
