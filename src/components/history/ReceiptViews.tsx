"use client";

import { useState } from "react";
import Link from "next/link";
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import { DisputeForm } from "@/components/support/DisputeForm";
import { MotionPageHeader } from "@/components/motion/PageChrome";
import { Reveal, HeroEnter } from "@/components/motion/Reveal";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatNigeriaDateTime } from "@/lib/time";

export type ReceiptTx = {
  orderRef: string;
  service: string;
  status: string;
  amount: number;
  phone: string | null;
  networkCode: string | null;
  meterNumber: string | null;
  smartCardNumber: string | null;
  customerName: string | null;
  payerName?: string | null;
  channel?: string | null;
  token: string | null;
  planName?: string | null;
  issuedAt?: string | null;
  trail: { at: string; status: string; note?: string }[];
};

function formatTrailTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return formatNigeriaDateTime(date);
}

export function ReceiptViews({ tx }: { tx: ReceiptTx }) {
  const [copiedRef, setCopiedRef] = useState(false);

  async function copyOrderRef() {
    try {
      await navigator.clipboard.writeText(tx.orderRef);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 1600);
    } catch {
      /* ignore */
    }
  }

  const body = (
    <>
      <ReceiptCard
        orderRef={tx.orderRef}
        service={tx.service}
        status={tx.status}
        amount={tx.amount}
        phone={tx.phone}
        networkCode={tx.networkCode}
        meterNumber={tx.meterNumber}
        smartCardNumber={tx.smartCardNumber}
        customerName={tx.customerName}
        payerName={tx.payerName}
        channel={tx.channel}
        token={tx.token}
        tokenLabel={tx.service === "EXAM_PIN" ? "Exam PIN" : "Electricity Token"}
        issuedAt={tx.issuedAt}
        planName={tx.planName || undefined}
      />

      {tx.trail.length > 0 && (
        <section className="surface mt-5 p-4 sm:p-5">
          <h2 className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/50">
            Status timeline
          </h2>
          <ol className="relative mt-4 space-y-4 pl-5 before:absolute before:bottom-1 before:left-[6px] before:top-1 before:w-px before:bg-line">
            {tx.trail.map((s, i) => {
              const isLast = i === tx.trail.length - 1;
              return (
                <li key={`${s.at}-${i}`} className="relative">
                  <span
                    className={
                      isLast
                        ? "absolute -left-[19px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-paper bg-green ring-2 ring-green/20"
                        : "absolute -left-[18px] top-1.5 h-2 w-2 rounded-full bg-ink/25"
                    }
                    aria-hidden
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={s.status} size="xs" />
                    <span className="font-mono-num text-[11px] text-ink/50">
                      {formatTrailTime(s.at)}
                    </span>
                  </div>
                  {s.note && (
                    <p className="mt-1 text-xs leading-relaxed text-ink/65">
                      {s.note}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </>
  );

  return (
    <>
      <MobileOnly>
        <div className="space-y-5 px-4 py-6">
          <HeroEnter delay={0}>
            <Link
              href="/history"
              className="link-draw inline-flex min-h-10 items-center text-sm font-medium text-green"
            >
              ← Back to history
            </Link>
          </HeroEnter>
          <Reveal delay={80}>{body}</Reveal>
          <Reveal delay={160}>
            <DisputeForm orderRef={tx.orderRef} />
          </Reveal>
        </div>
      </MobileOnly>
      <DesktopOnly>
        <div className="px-7 py-6 xl:px-9">
          <MotionPageHeader
            kicker="Verified Receipt"
            title={tx.orderRef}
            description="Official verified receipt and delivery audit trail for this order."
            actions={
              <Link href="/history" className="link-draw text-sm font-medium text-green">
                ← Back to activity
              </Link>
            }
          />
          <div className="grid max-w-4xl gap-6 lg:grid-cols-5">
            <Reveal delay={100} className="lg:col-span-3">
              {body}
            </Reveal>
            <Reveal delay={160} className="space-y-4 lg:col-span-2">
              <div className="wallet-card rounded-[22px] p-5 text-white">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-[#f2a63d]">
                  Order Support
                </p>
                <p className="mt-2 text-sm leading-relaxed text-white/75">
                  Quote this order reference or open a dispute below for instant support review.
                </p>
                <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/[0.08] px-3 py-2.5">
                  <p className="font-mono-num truncate text-sm font-semibold text-white">
                    {tx.orderRef}
                  </p>
                  <button
                    type="button"
                    onClick={() => void copyOrderRef()}
                    className="pressable shrink-0 rounded-lg bg-[#f9f8f3] px-2.5 py-1 font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#052318]"
                  >
                    {copiedRef ? "Copied ✓" : "Copy"}
                  </button>
                </div>
              </div>
              <DisputeForm orderRef={tx.orderRef} />
            </Reveal>
          </div>
        </div>
      </DesktopOnly>
    </>
  );
}
