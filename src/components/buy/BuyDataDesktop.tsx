"use client";

import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import { BuyDataFormBody } from "@/components/buy/BuyDataMobile";
import { Reveal } from "@/components/motion/Reveal";
import type { BuyDataState } from "@/hooks/useBuyData";
import { Card } from "@/components/ui/Card";

export function BuyDataDesktop(s: BuyDataState) {
  const insufficient =
    s.balance != null &&
    s.selected != null &&
    s.balance < s.selected.retailPrice;

  return (
    <div className="px-7 py-6 xl:px-9">
      <div className="grid max-w-6xl items-start gap-6 xl:grid-cols-12">
        <Reveal delay={60} className="xl:col-span-7">
          <Card className="space-y-5 p-6 xl:p-7">
            <div className="border-b border-ink/[0.07] pb-4">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-green">
                Data Bundles · All Networks
              </p>
              <h2 className="mt-1 text-lg font-bold tracking-[-0.02em] text-ink">
                Select recipient &amp; bundle
              </h2>
            </div>
            <BuyDataFormBody s={s} />
          </Card>
        </Reveal>

        <Reveal delay={120} className="xl:col-span-5">
          <aside className="wallet-card sticky top-20 overflow-hidden rounded-[24px] p-6 text-white">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-[#f2a63d]">
                Live Order Preview
              </p>
              <span className="rounded-full border border-emerald-400/25 bg-emerald-400/15 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#86efac]">
                Auto-Refund
              </span>
            </div>

            {s.selected ? (
              <div className="mt-5 space-y-4">
                <div>
                  <p className="font-mono-num text-[11px] uppercase tracking-wider text-white/62">
                    {s.selected.networkCode} · {s.selected.type} ·{" "}
                    {s.selected.validityDays} days
                  </p>
                  <p className="mt-1 text-xl font-bold tracking-[-0.02em] text-white">
                    {s.selected.name}
                  </p>
                  <p className="font-num mt-2 text-[38px] font-bold leading-none tracking-[-0.04em] text-white">
                    {formatNaira(s.selected.retailPrice)}
                  </p>
                </div>

                <dl className="divide-y divide-white/10 border-y border-white/10 text-xs">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-white/60">Recipient</dt>
                    <dd className="font-mono-num font-semibold text-white">
                      {s.local ? formatPhoneDisplay(s.local) : "Enter phone"}
                    </dd>
                  </div>
                  {s.balance != null && (
                    <>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-white/60">Wallet balance</dt>
                        <dd className="font-num font-semibold text-white">
                          {formatNaira(s.balance)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between py-2.5">
                        <dt className="text-white/60">Balance after</dt>
                        <dd
                          className={
                            insufficient
                              ? "font-num font-semibold text-[#ff9b9e]"
                              : "font-num font-semibold text-[#86efac]"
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
              <div className="mt-6 rounded-2xl border border-white/12 bg-white/[0.06] p-5 text-sm text-white/70">
                Select a bundle from the form to preview total debit and
                post-purchase wallet balance.
              </div>
            )}

            <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.06] p-3.5 font-mono-num text-[10px] leading-relaxed tracking-wide text-white/68">
              INSTANT STATUS TRAIL
              <br />
              PENDING → PROCESSING → DELIVERED
            </div>
          </aside>
        </Reveal>
      </div>
    </div>
  );
}
