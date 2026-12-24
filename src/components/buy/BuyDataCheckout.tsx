"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { PlanGrid } from "@/components/buy/PlanGrid";
import { useEntrance } from "@/components/buy/useEntrance";
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import { CheckoutLayout, FormBlock } from "@/components/services/CheckoutLayout";
import { RecipientPicker } from "@/components/services/RecipientPicker";
import { Glyph } from "@/components/ui/Glyph";
import { NETWORK_LOOK } from "@/components/ui/NetworkSquares";
import type { BuyDataState, Plan, TypeFilter } from "@/hooks/useBuyData";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/money";
import { formatPhoneDisplay, NETWORK_LABELS } from "@/lib/phone";
import { faceValueOf } from "@/lib/receipt-text";

const TYPES: TypeFilter[] = ["ALL", "SME", "CG", "SME2", "GIFTING"];
const TYPE_LABELS: Record<TypeFilter, string> = {
  ALL: "All types",
  SME: "SME",
  CG: "CG",
  SME2: "SME2",
  GIFTING: "Gifting",
};

const PERIODS = [
  { key: "ALL", label: "Any length", match: () => true },
  { key: "DAY", label: "Daily", match: (d: number) => d <= 3 },
  { key: "WEEK", label: "Weekly", match: (d: number) => d > 3 && d <= 14 },
  { key: "MONTH", label: "Monthly", match: (d: number) => d > 14 && d <= 31 },
  { key: "LONG", label: "Longer", match: (d: number) => d > 31 },
] as const;
type Period = (typeof PERIODS)[number]["key"];

function planSize(plan: Plan) {
  if (plan.sizeMb >= 1024) return `${Number((plan.sizeMb / 1024).toFixed(2))}GB`;
  return plan.sizeMb > 0 ? `${plan.sizeMb}MB` : plan.name;
}

function validity(days: number) {
  return `${days} day${days === 1 ? "" : "s"}`;
}

export function BuyDataCheckout({ s }: { s: BuyDataState }) {
  const [period, setPeriod] = useState<Period>("ALL");
  const selected = s.selected;
  const periods = PERIODS.filter(
    (p) => p.key === "ALL" || s.filtered.some((plan) => p.match(plan.validityDays))
  );
  const activePeriod = periods.find((p) => p.key === period) || PERIODS[0];
  const list = s.filtered.filter((plan) => activePeriod.match(plan.validityDays));
  const needsNumber = !s.network && !s.local && !selected;
  const to = s.local ? formatPhoneDisplay(s.local) : "";
  const offText =
    s.dataOff && s.network ? `${NETWORK_LABELS[s.network]} data is not available right now.` : null;
  const gridKey = needsNumber ? "" : `${s.network}|${s.typeFilter}|${activePeriod.key}`;
  // On first load the grid already arrives with its block.
  const arriving = useEntrance(needsNumber ? "none" : gridKey, { first: false });

  return (
    <CheckoutLayout
      onSubmit={s.openConfirm}
      service="Data"
      rows={[
        { label: "Recipient", value: to },
        { label: "Network", value: s.network ? NETWORK_LABELS[s.network] : "" },
        { label: "Plan", value: selected?.name },
        { label: "Validity", value: selected ? validity(selected.validityDays) : "" },
      ]}
      total={selected?.price || 0}
      balance={s.purchase.balance}
      disabled={!selected || !s.local}
      disabledHint={!s.local ? "Enter a number" : (offText?.slice(0, -1) ?? "Choose a plan")}
      error={s.purchase.error}
    >
      <FormBlock title="Recipient">
        <RecipientPicker
          value={s.phone}
          onChange={s.setPhone}
          selfPhone={s.selfPhone}
          saved={s.beneficiaries}
        />
        <NetworkRead network={s.network} />
      </FormBlock>

      <FormBlock
        title="Plan"
        aside={
          !needsNumber &&
          !offText && (
            <span className="num text-xs font-semibold text-ink/65">{list.length} available</span>
          )
        }
      >
        {needsNumber ? (
          <Empty text="Enter a number to see plans" arriving={arriving} />
        ) : offText ? (
          <Empty text={offText} arriving={arriving} />
        ) : (
          <>
            <div className="flex flex-col gap-1.5 xl:flex-row xl:items-center xl:justify-between">
              <div
                className="no-scrollbar flex gap-1.5 overflow-x-auto py-0.5"
                role="group"
                aria-label="Filter plans by type"
              >
                {TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="chip"
                    aria-pressed={s.typeFilter === t}
                    onClick={() => s.setTypeFilter(t)}
                  >
                    {TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
              {periods.length > 2 && (
                <div className="segmented flex w-full xl:w-auto [&>button]:px-2" role="group" aria-label="Filter plans by validity">
                  {periods.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      aria-pressed={activePeriod.key === p.key}
                      onClick={() => {
                        setPeriod(p.key);
                        // Same as the type filter: never pay for a plan the grid no longer shows.
                        if (selected && !p.match(selected.validityDays)) s.setSelectedId("");
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {list.length === 0 ? (
              <Empty
                text="No plans of this type for this network. Try another type."
                arriving={arriving}
              />
            ) : (
              <PlanGrid
                label="Data plans"
                arriveKey={gridKey}
                arriving={arriving}
                value={selected?.id || ""}
                items={list.map((plan) => ({
                  id: plan.id,
                  title: planSize(plan),
                  meta: (
                    <>
                      <span className="block font-semibold text-ink">{validity(plan.validityDays)}</span>
                      {s.network ? "" : `${NETWORK_LABELS[plan.networkCode]} · `}
                      {TYPE_LABELS[plan.type as TypeFilter] || plan.type}
                    </>
                  ),
                  price: formatPrice(plan.price),
                }))}
                onSelect={s.setSelectedId}
              />
            )}
          </>
        )}
      </FormBlock>
    </CheckoutLayout>
  );
}

/** The network the number belongs to. It is read from the number, so there is nothing to press. */
/** The number decides the network here, so this tells and does not ask. */
function NetworkRead({ network }: { network: BuyDataState["network"] }) {
  const look = NETWORK_LOOK.find(({ code }) => code === network);
  return (
    <div role="status">
      {look && network && (
        <p
          key={network}
          className={cn("pop flex h-12 items-center gap-2.5 rounded-control px-4 text-sm font-bold", look.chosen)}
        >
          <span aria-hidden className="h-3 w-3 rounded-[4px] bg-current" />
          {NETWORK_LABELS[network]}
          <span className="sr-only"> network detected</span>
        </p>
      )}
    </div>
  );
}

function Empty({ text, arriving }: { text: string; arriving: boolean }) {
  return (
    <div className={cn("flex min-h-40 flex-col items-start justify-end gap-3 rounded-[18px] bg-well p-4", arriving && "rise")}>
      <Glyph name="data" size={32} lit={false} cut="var(--well)" className="text-ink/45" />
      <p className="max-w-xs text-sm font-semibold text-ink/72">{text}</p>
    </div>
  );
}

export function BuyDataConfirmSheet({ s }: { s: BuyDataState }) {
  const router = useRouter();
  const { order } = s.purchase;
  const to = s.local ? formatPhoneDisplay(s.local) : "";
  return (
    <ConfirmPurchaseSheet
      {...s.purchase.sheet}
      what={`${s.network ? `${NETWORK_LABELS[s.network]} ` : ""}${s.selected?.name || "Data"}`}
      to={to}
      rows={
        s.selected ? [{ label: "Validity", value: validity(s.selected.validityDays) }] : []
      }
      delivered={
        order && (
          <ReceiptCard
            orderRef={order.orderRef}
            service="DATA"
            status={order.status}
            issuedAt={order.deliveredAt}
            amount={order.amount}
            faceValue={faceValueOf(order.meta)}
            phone={s.local}
            networkCode={s.network}
            planName={s.selected?.name}
            ussdHint={s.ussdHint}
            celebrate
            onClose={() => router.push(`/history/${order.orderRef}`)}
          />
        )
      }
    />
  );
}
