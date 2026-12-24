"use client";

import { useId, useState } from "react";
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import { OrderProgress } from "@/components/buy/StatusTrail";
import { DisputeForm } from "@/components/support/DisputeForm";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { repeatHref, type DashboardTx } from "@/components/dashboard/types";
import { customerTrail, type TransferIn } from "@/lib/receipt-text";
import { cn } from "@/lib/cn";
import { formatNigeriaDateTime } from "@/lib/time";
import { RefreshWhenEnded } from "./RefreshWhenEnded";

export type ReceiptTx = {
  orderRef: string;
  service: string;
  status: string;
  amount: number;
  phone: string | null;
  networkCode: string | null;
  planId?: string | null;
  meterNumber: string | null;
  smartCardNumber: string | null;
  customerName: string | null;
  payerName?: string | null;
  channel?: string | null;
  /** True for money received from another wallet. */
  incoming?: boolean;
  transferIn?: TransferIn | null;
  token: string | null;
  planName?: string | null;
  /** Airtime or electricity delivered, when that is not what was paid. */
  faceValue?: number | null;
  issuedAt?: string | null;
  trail: { at: string; status: string; note?: string; label?: string }[];
};

function formatTrailTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return formatNigeriaDateTime(date);
}

/** Where "do this again" leads, or null when there is nothing to repeat. */
function repeatTarget(tx: ReceiptTx): { href: string; label: string; icon: IconName } | null {
  switch (tx.service) {
    case "DATA":
    case "AIRTIME":
    case "ELECTRICITY":
    case "CABLE":
    case "IDENTITY":
      return { href: repeatHref(tx as unknown as DashboardTx), label: "Buy again", icon: "repeat" };
    case "EXAM_PIN":
      return { href: "/services?service=pins", label: "Buy again", icon: "repeat" };
    case "WALLET_TRANSFER":
      if (tx.incoming) return null;
      return { href: "/wallet?action=send", label: "Send money again", icon: "send" };
    default:
      return null;
  }
}

function Timeline({ trail, status, service }: { trail: ReceiptTx["trail"]; status: string; service: string }) {
  if (trail.length === 0) return null;
  return (
    <section className="surface p-5">
      <h2 className="sr-only">Status timeline</h2>
      <OrderProgress status={status} service={service} />
      <ol className="mt-4">
        {customerTrail(trail).map((step, i) => {
          const isLast = i === trail.length - 1;
          const note = step.note;
          return (
            <li key={`${step.at}-${i}`} className="relative flex gap-3 pb-4 last:pb-0">
              {!isLast && (
                <span aria-hidden className="grow-y absolute bottom-0 left-[5px] top-4 w-px bg-line-strong" style={{ transformOrigin: "top" }} />
              )}
              <span
                aria-hidden
                className={cn(
                  "relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-[3px] border-2",
                  isLast ? "border-ink bg-ink" : "border-line-strong bg-card"
                )}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <StatusBadge status={step.status} size="xs" />
                  <span className="num text-xs text-ink/65">{formatTrailTime(step.at)}</span>
                </div>
                {note && note.toUpperCase() !== step.status && (
                  <p className="mt-1 text-[13px] leading-relaxed text-ink/72">{note}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function ReceiptViews({ tx }: { tx: ReceiptTx }) {
  const [reporting, setReporting] = useState(false);
  const reportId = useId();
  const repeat = repeatTarget(tx);

  return (
    <div className="rise mx-auto max-w-[30rem] px-3 pb-3 pt-1 lg:max-w-[1100px] lg:px-gutter lg:pb-gutter lg:pt-0">
      <h1 className="sr-only">Receipt {tx.orderRef}</h1>
      <RefreshWhenEnded orders={[tx]} />
      <ReceiptCard
        split
        orderRef={tx.orderRef}
        service={tx.service}
        status={tx.status}
        amount={tx.amount}
        faceValue={tx.faceValue}
        phone={tx.phone}
        networkCode={tx.networkCode}
        meterNumber={tx.meterNumber}
        smartCardNumber={tx.smartCardNumber}
        customerName={tx.customerName}
        payerName={tx.payerName}
        transferIn={tx.transferIn}
        channel={tx.channel}
        token={tx.token}
        tokenLabel={tx.service === "EXAM_PIN" ? "Exam PIN" : "Electricity token"}
        issuedAt={tx.issuedAt}
        planName={tx.planName || undefined}
        timeline={<Timeline trail={tx.trail} status={tx.status} service={tx.service} />}
        extraActions={
          <>
            <div className="grid gap-2">
              {repeat && (
                <ButtonLink href={repeat.href} variant="ghost">
                  <Icon name={repeat.icon} size={18} />
                  {repeat.label}
                </ButtonLink>
              )}
              <Button
                variant="soft"
                onClick={() => setReporting((value) => !value)}
                aria-expanded={reporting}
                aria-controls={reportId}
              >
                <Icon name="alert" size={18} />
                Report a problem
              </Button>
            </div>
            <div id={reportId} className="rise [--i:0]" hidden={!reporting}>
              <DisputeForm orderRef={tx.orderRef} />
            </div>
          </>
        }
      />
    </div>
  );
}
