"use client";

import { Squares } from "@/components/ui/Squares";
import { cn } from "@/lib/cn";
import { customerTrail, isWaiting } from "@/lib/receipt-text";

function sentence(status: string) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

/** Services a supplier delivers. Money moving between wallets has no network to wait for. */
const SENT_OUT = ["DATA", "AIRTIME", "ELECTRICITY", "CABLE", "EXAM_PIN", "IDENTITY"];

/**
 * How far an order is, in the four squares of the mark: paid, sent, network, delivered.
 * Only what the data shows is filled: the last square is for delivered and nothing else.
 */
export function OrderProgress({ status, service }: { status: string; service?: string }) {
  const s = status.toUpperCase();
  const ended = s === "FAILED" || s === "REFUNDED";
  const sentOut = !service || SENT_OUT.includes(service);
  const waiting = isWaiting(s);
  const lit = ended ? 0 : !waiting ? 4 : sentOut && s === "PROCESSING" ? 2 : 0;
  const words = ended
    ? sentence(s)
    : !waiting
      ? sentOut ? "Delivered" : "Completed"
      : !sentOut
        ? "Waiting"
        : s === "PROCESSING" ? "Sent, waiting for the network" : "Order created";

  return (
    <div
      className={cn(
        "flex items-center gap-3",
        s === "FAILED" ? "text-danger" : !ended && waiting ? "text-info" : "text-ink"
      )}
    >
      <Squares lit={lit} className="text-[34px]" />
      <p className="display min-w-0 text-xl leading-6">{words}</p>
    </div>
  );
}

export function StatusTrail({
  steps,
  activeStatus,
}: {
  steps?: { at: string; status: string; note?: string }[];
  activeStatus?: string;
}) {
  const current = (activeStatus || steps?.[steps.length - 1]?.status || "PENDING").toUpperCase();

  return (
    <div aria-live="polite" aria-atomic="false" className="rounded-[18px] bg-well p-3.5">
      <OrderProgress status={current} />
      {steps && steps.length > 0 && (
        <ul className="mt-3 max-h-28 space-y-1 overflow-y-auto border-t border-line pt-2">
          {customerTrail(steps).map((s, i) => (
            <li key={i} className="num text-xs text-ink/65">
              <span className="font-bold text-ink">{sentence(s.status)}</span>
              {s.note ? ` · ${s.note}` : ""}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
