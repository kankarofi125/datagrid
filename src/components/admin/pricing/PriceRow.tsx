"use client";

import { memo, type KeyboardEvent } from "react";
import {
  asTyped,
  profitOn,
  readDraft,
  type Change,
  type Draft,
} from "@/components/admin/pricing/drafts";
import { dayAndTime, day } from "@/components/admin/pricing/words";
import { wholesalerLabel } from "@/components/admin/format";
import { Switch } from "@/components/admin/tables";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/money";
import { itemProblem, type Price, type PriceItem } from "@/lib/pricing/rules";

/** Shared by the header line and each row, so the columns meet. */
export const PRICE_COLUMNS =
  "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_9.5rem_9.5rem_4.5rem] lg:gap-x-3 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_12rem_12rem_5rem] xl:gap-x-5";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** A price read this long before the last check was not part of it. */
const BEHIND_MS = 60 * 60 * 1000;

export type RowActions = {
  type: (item: PriceItem, field: keyof Price, value: string) => void;
  tidy: (item: PriceItem) => void;
  flip: (id: string, on: boolean) => void;
};

type Props = {
  item: PriceItem;
  /** Its name with the network or company, for screen readers. */
  name: string;
  draft: Draft | undefined;
  change: Change | undefined;
  editable: boolean;
  checkedAt: string | null;
  now: number;
  actions: RowActions;
};

export const PriceRow = memo(function PriceRow({
  item,
  name,
  draft,
  change,
  editable,
  checkedAt,
  now,
  actions,
}: Props) {
  const warning = itemProblem(item);
  const typed = draft ?? {
    customer: asTyped(item.customer),
    reseller: asTyped(item.reseller),
    from: item,
  };
  // Each field is read by itself, so a mistake in one keeps the other's profit.
  const read = (text: string) => readDraft({ ...typed, customer: text, reseller: "" })?.customer ?? null;
  const customer = read(typed.customer);
  const reseller = typed.reseller.trim() ? read(typed.reseller) : customer;

  const changed = (field: keyof Price) => {
    if (!change) return false;
    return change.next ? change.next[field] !== item[field] : typed[field] !== asTyped(item[field]);
  };

  const field = (which: keyof Price, label: string, price: number | null) => {
    const altered = changed(which);
    const saved = item[which];
    const profit = <Profit item={item} price={price} />;
    return (
      <div className="min-w-0">
        <p aria-hidden className="mb-1 text-xs font-medium text-ink/65 lg:sr-only">
          {label}
        </p>
        {editable ? (
          <span className="relative block">
            <span
              aria-hidden
              className="num pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink/65"
            >
              ₦
            </span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              enterKeyHint="next"
              data-price={which}
              data-item={item.id}
              aria-label={`${label}, ${name}`}
              value={typed[which]}
              placeholder={
                which === "reseller" ? typed.customer || asTyped(item.customer) : undefined
              }
              onChange={(event) => actions.type(item, which, event.target.value)}
              onBlur={() => actions.tidy(item)}
              onKeyDown={(event) => onFieldKey(event, () => actions.type(item, which, asTyped(saved)))}
              className={cn(
                "num h-11 w-full min-w-0 scroll-mb-56 scroll-mt-32 rounded-control border-2 pl-7 pr-2 text-[17px] font-bold text-ink placeholder:font-medium placeholder:text-ink/65 focus:border-forest focus:bg-card focus:outline-none focus:ring-[3px] focus:ring-moss-light/40 lg:h-10 lg:text-[15px]",
                altered ? "border-forest bg-card" : "border-transparent bg-well"
              )}
            />
          </span>
        ) : saved === null ? (
          <p className="text-[13px] leading-6 text-ink/72">Same as customers</p>
        ) : (
          <p className="num text-[15px] font-semibold leading-6 text-ink">{formatPrice(saved)}</p>
        )}
        {profit}
        {altered ? (
          <p className="mt-0.5 text-xs font-semibold text-ink">
            {saved === null ? (
              "Was same as customers"
            ) : (
              <>
                Was <span className="num">{formatPrice(saved)}</span>
              </>
            )}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <li className={cn("grid grid-cols-2 items-start gap-x-3 gap-y-2.5 px-3.5 py-3.5 lg:px-5 lg:py-2.5", change && "bg-info-soft", PRICE_COLUMNS)}>
      <div className="col-span-2 col-start-1 row-start-1 min-w-0 pr-20 lg:col-span-1 lg:pr-0">
        <p className="break-words text-[15px] font-bold leading-5 text-ink">{item.name}</p>
        {item.detail ? <p className="mt-0.5 text-xs text-ink/65">{item.detail}</p> : null}
        {warning ? (
          <p className="mt-1 flex items-start gap-1 text-xs font-medium text-warning">
            <Icon name="alert" size={14} className="mt-px shrink-0" />
            {warning}
          </p>
        ) : null}
      </div>

      <Provider item={item} checkedAt={checkedAt} now={now} />

      {field("customer", "Customers pay", customer)}
      {field("reseller", "Resellers pay", reseller)}

      <div className="col-start-2 row-start-1 justify-self-end lg:col-start-5 lg:-mt-0.5">
        <Switch
          checked={item.on}
          onChange={() => actions.flip(item.id, !item.on)}
          label={`${name} on sale`}
          showState
        />
      </div>

      {change?.issue || change?.moved ? (
        <div className="col-span-full space-y-1.5">
          {change.moved ? (
            <IssueLine tone="warning">
              Someone else changed this to {formatPrice(item.customer)}
              {item.reseller === null ? "" : ` (resellers ${formatPrice(item.reseller)})`} while you
              were editing.
            </IssueLine>
          ) : null}
          {change.issue ? (
            <IssueLine tone={change.issue.level === "stop" ? "danger" : "warning"}>
              {change.issue.message}
            </IssueLine>
          ) : null}
        </div>
      ) : null}
    </li>
  );
});

/** Enter goes to the same field of the next item; Escape puts the saved price back. */
function onFieldKey(event: KeyboardEvent<HTMLInputElement>, restore: () => void) {
  const input = event.currentTarget;
  if (event.key === "Escape") {
    event.preventDefault();
    restore();
    return;
  }
  if (event.key !== "Enter") return;
  event.preventDefault();
  const all = Array.from(
    document.querySelectorAll<HTMLInputElement>(`input[data-price="${input.dataset.price}"]`)
  );
  const next = all[all.indexOf(input) + (event.shiftKey ? -1 : 1)];
  next?.focus();
  next?.select();
}

function IssueLine({ tone, children }: { tone: "danger" | "warning"; children: React.ReactNode }) {
  return (
    <p
      className={cn(
        "flex items-start gap-1.5 rounded-control px-3 py-2 text-xs font-medium",
        tone === "danger" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning"
      )}
    >
      <Icon name="alert" size={14} className="mt-px shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

function Profit({ item, price }: { item: PriceItem; price: number | null }) {
  if (price === null) return null;
  const profit = profitOn(item, price);
  if (!profit) return <p className="mt-1 text-xs text-ink/65">Profit not known</p>;
  const { naira, percent } = profit;
  const per = item.service === "AIRTIME" ? " per ₦100" : "";
  if (naira === 0) return <p className="mt-1 text-xs font-semibold text-warning">You keep nothing{per}</p>;
  return (
    <p
      className={cn(
        "mt-1 inline-block max-w-full rounded-[7px] px-1.5 py-0.5 text-xs font-bold",
        naira > 0 ? "bg-success-soft text-success" : "bg-danger-soft text-danger"
      )}
    >
      You {naira > 0 ? "keep" : "lose"} <span className="num">{formatPrice(Math.abs(naira))}</span>
      {per}
      {naira > 0 && !per && percent !== null ? (
        <span className="num"> ({percent < 1 ? percent.toFixed(1) : Math.round(percent)}%)</span>
      ) : null}
    </p>
  );
}

function Provider({
  item,
  checkedAt,
  now,
}: {
  item: PriceItem;
  checkedAt: string | null;
  now: number;
}) {
  const { state, amount, from, product, source, at, was, changedAt, offers, note } = item.provider;
  const known = state === "price" && amount !== null;
  const recent = was !== null && changedAt !== null && now - Date.parse(changedAt) < WEEK_MS;
  const behind = at && checkedAt && Date.parse(checkedAt) - Date.parse(at) > BEHIND_MS;

  return (
    <div className="col-span-2 min-w-0 text-xs text-ink/65 lg:col-span-1">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span aria-hidden className="font-medium lg:sr-only">
          Provider price
        </span>
        <span className="sr-only max-lg:hidden">Provider price: </span>
        {known ? (
          <span className="num text-[17px] font-bold text-ink lg:text-[15px] lg:leading-10">
            {item.service === "ELECTRICITY" && amount === 0 ? "Adds nothing" : formatPrice(amount)}
          </span>
        ) : (
          <span className={cn("text-[13px] lg:leading-10", state === "not_sold" && "font-semibold text-warning")}>
            {state === "not_sold" ? "Not sold by the provider now" : "Not known yet"}
          </span>
        )}
      </p>
      {known && recent && amount !== was ? (
        <p
          className={cn(
            "mt-0.5 flex items-center gap-1 font-medium",
            amount > was ? "text-warning" : "text-success"
          )}
        >
          <Icon name={amount > was ? "arrow-up-right" : "arrow-down-left"} size={13} />
          {amount > was ? "Up" : "Down"} from <span className="num">{formatPrice(was)}</span>
        </p>
      ) : null}
      {known && from ? <p className="mt-0.5">{wholesalerLabel(from)}</p> : null}
      {product ? <p className="mt-0.5 break-words">Matched to “{product}”</p> : null}
      {known && source === "order" && at ? (
        <p className="mt-0.5">From the last order, {day(at)}</p>
      ) : behind ? (
        <p className="mt-0.5">As of {dayAndTime(at)}</p>
      ) : null}
      {note ? <p className="mt-0.5 break-words">{note}</p> : null}
      {offers.length > 1 ? (
        <details className="group">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-0.5 font-semibold text-moss lg:min-h-7 [&::-webkit-details-marker]:hidden">
            {offers.length} providers
            <Icon name="chevron-down" size={14} className="group-open:rotate-180" />
          </summary>
          <ul className="max-w-56 space-y-1 rounded-control bg-well px-3 py-2">
            {offers.map((offer) => (
              <li key={offer.from} className="flex justify-between gap-3">
                <span>{wholesalerLabel(offer.from)}</span>
                <span className="num font-semibold text-ink">{formatPrice(offer.amount)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
