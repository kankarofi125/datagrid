"use client";

import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import { BuyDataFormBody } from "@/components/buy/BuyDataMobile";
import { Reveal } from "@/components/motion/Reveal";
import { MotionPageHeader } from "@/components/motion/PageChrome";
import type { BuyDataState } from "@/hooks/useBuyData";
import { Card } from "@/components/ui/Card";

export function BuyDataDesktop(s: BuyDataState) {
  const insufficient =
    s.balance != null &&
    s.selected != null &&
    s.balance < s.selected.retailPrice;

  return (
    <div className="px-8 py-8 xl:px-10">
      <MotionPageHeader
        kicker="VTU DESK · DATA"
        title="BUY DATA."
        description="Enter a line, pick a plan, confirm with PIN. Wallet debits before the provider fires — failures auto-refund."
      />

      <div className="grid max-w-6xl items-start gap-8 xl:grid-cols-12">
        <Reveal delay={80} className="xl:col-span-7">
          <Card className="space-y-5 p-6 xl:p-8">
            <BuyDataFormBody s={s} />
          </Card>
        </Reveal>

        <Reveal delay={140} className="xl:col-span-5">
          <aside className="wallet-card sticky top-20 overflow-hidden rounded-[24px] border border-white/10 p-6 text-paper">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-amber">
                Live order preview
              </p>
              <span className="rounded-full border border-white/14 bg-white/[0.08] px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-paper/80">
                AUTO-REFUND
              </span>
            </div>

            {s.selected ? (
              <div className="mt-5 space-y-4">
                <div>
                  <p className="font-mono-num text-xs uppercase tracking-wider text-paper/65">
                    {s.selected.networkCode} · {s.selected.type} ·{" "}
                    {s.selected.validityDays} days
                  </p>
                  <p className="mt-1 text-2xl font-bold text-paper">
                    {s.selected.name}
                  </p>
                  <p className="font-mono-num mt-2 text-4xl font-bold tabular-nums text-amber">
                    {formatNaira(s.selected.retailPrice)}
                  </p>
                </div>

                <dl className="divide-y divide-white/10 border-y border-white/10 text-xs">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-paper/60">Recipient</dt>
                    <dd className="font-mono-num font-semibold text-paper">
                      {s.local ? formatPhoneDisplay(s.local) : "Enter phone"}
                    </dd>
                  </div>
                  {s.balance != null && (
                    <>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-paper/60">Wallet balance</dt>
                        <dd className="font-mono-num font-semibold tabular-nums text-paper">
                          {formatNaira(s.balance)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-paper/60">Balance after</dt>
                        <dd
                          className={
                            insufficient
                              ? "font-mono-num font-semibold text-[#ff8b8e]"
                              : "font-mono-num font-semibold tabular-nums text-[#86edb0]"
                          }
                        >
                          {insufficient
                            ? "Insufficient funds"
                            : formatNaira(
                                Math.max(0, s.balance - s.selected.retailPrice)
                              )}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-white/12 bg-white/[0.05] p-5 text-sm text-paper/70">
                Select a bundle from the form to preview total debit and
                post-purchase wallet balance.
              </div>
            )}

            <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.06] p-3.5 font-mono-num text-[10px] leading-relaxed tracking-wide text-paper/72">
              STATUS TRAIL ON CONFIRM
              <br />
              PENDING → PROCESSING → DELIVERED
            </div>
          </aside>
        </Reveal>
      </div>
    </div>
  );
}
