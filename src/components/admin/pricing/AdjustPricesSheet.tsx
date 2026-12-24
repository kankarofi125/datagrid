"use client";

import { useState, type FormEvent } from "react";
import {
  adjustPrice,
  changesIn,
  newDraft,
  ROUNDING,
  type Adjustment,
  type Rule,
} from "@/components/admin/pricing/drafts";
import { count, fullName, ITEM_NOUN } from "@/components/admin/pricing/words";
import { SegmentedControl } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Sheet } from "@/components/ui/Sheet";
import { formatPrice, parseStrictAmount } from "@/lib/money";
import type { Price, PriceItem, PricingPage, ServiceCode } from "@/lib/pricing/rules";

type Mode = "leave" | "provider" | "plus" | "minus" | "set" | "same";
type Side = { mode: Mode; amount: string; unit: Rule["unit"] };

const UNTOUCHED: Side = { mode: "leave", amount: "", unit: "naira" };
const takesAmount = (mode: Mode) => mode !== "leave" && mode !== "same";

/** Null: leave it. Undefined: the amount is still missing. */
function ruleOf({ mode, amount, unit }: Side): Rule | "same" | null | undefined {
  if (mode === "leave") return null;
  if (mode === "same") return "same";
  const n = parseStrictAmount(amount);
  if (n === null) return undefined;
  if (mode === "set") return { base: "zero", add: n, unit: "naira" };
  return {
    base: mode === "provider" ? "provider" : "now",
    add: mode === "minus" ? -n : n,
    unit,
  };
}

export function AdjustPricesSheet({
  page,
  service,
  items,
  onFill,
  onClose,
}: {
  page: PricingPage;
  service: ServiceCode;
  /** The items listed behind the sheet. */
  items: PriceItem[];
  onFill: (
    rows: { item: PriceItem; next: Price }[],
    sides: { customer: boolean; reseller: boolean }
  ) => void;
  onClose: () => void;
}) {
  const [customer, setCustomer] = useState(UNTOUCHED);
  const [reseller, setReseller] = useState(UNTOUCHED);
  const [roundTo, setRoundTo] = useState(0);

  const customerRule = ruleOf(customer);
  const resellerRule = ruleOf(reseller);
  const ready =
    customerRule !== undefined &&
    resellerRule !== undefined &&
    (customerRule !== null || resellerRule !== null);
  const how: Adjustment | null = ready
    ? { customer: customerRule as Rule | null, reseller: resellerRule, roundTo }
    : null;

  const worked = how ? items.map((item) => ({ item, next: adjustPrice(item, how) })) : [];
  const rows = worked.flatMap(({ item, next }) => (next ? [{ item, next }] : []));
  const moving = rows.filter(
    ({ item, next }) => changesIn([item], { [item.id]: newDraft(item, next) }).length > 0
  );
  const skipped = worked.length - rows.length;
  const noun = ITEM_NOUN[service];

  function submit(event: FormEvent) {
    event.preventDefault();
    if (moving.length === 0) return;
    onFill(rows, { customer: customerRule !== null, reseller: resellerRule !== null });
    onClose();
  }

  const connected = page.prices.connected;

  return (
    <Sheet open onClose={onClose} title="Adjust prices">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-[13px] text-ink/72">
          Applies to the {count(items.length, noun)} shown.
          {service === "AIRTIME" ? " Prices are for every ₦100 of airtime." : ""}
        </p>
        <Block title="Customers" side={customer} onChange={setCustomer} connected={connected} />
        <Block title="Resellers" side={reseller} onChange={setReseller} connected={connected} resellers />
        <Select
          label="Round up to"
          name="round"
          value={roundTo}
          onChange={(event) => setRoundTo(Number(event.target.value))}
        >
          {ROUNDING[service].map((step) => (
            <option key={step} value={step}>
              {step === 0 ? "No rounding" : formatPrice(step)}
            </option>
          ))}
        </Select>

        <div aria-live="polite" className="rounded-control bg-well px-3.5 py-3 text-[13px]">
          {!how ? (
            <p className="text-ink/60">Choose what to change to see the new prices.</p>
          ) : (
            <>
              <ul className="space-y-2">
                {moving.slice(0, 3).map(({ item, next }) => (
                  <li key={item.id}>
                    <p className="font-semibold text-ink">{fullName(page, item)}</p>
                    {next.customer !== item.customer ? (
                      <Move from={item.customer} to={next.customer} who="Customers" />
                    ) : null}
                    {next.reseller !== item.reseller ? (
                      <Move from={item.reseller} to={next.reseller} who="Resellers" />
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className={moving.length > 0 ? "mt-2.5 text-ink/72" : "text-ink/72"}>
                {moving.length === 0
                  ? "No prices change."
                  : `${count(moving.length, ["price changes", "prices change"])}.`}
                {skipped > 0
                  ? ` ${skipped} ${skipped === 1 ? "is" : "are"} skipped because the provider's price is not known.`
                  : ""}
              </p>
            </>
          )}
        </div>

        <Button type="submit" variant="secondary" size="lg" fullWidth disabled={moving.length === 0}>
          Fill in new prices
        </Button>
        <p className="text-center text-xs text-ink/60">Nothing is saved until you press Save.</p>
      </form>
    </Sheet>
  );
}

function Move({ from, to, who }: { from: number | null; to: number | null; who: string }) {
  const show = (price: number | null) => (price === null ? "same as customers" : formatPrice(price));
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-ink/72">
      {who}
      <span className="num">{show(from)}</span>
      <Icon name="arrow-right" size={13} />
      <span className="sr-only">to</span>
      <span className="num font-semibold text-ink">{show(to)}</span>
    </p>
  );
}

function Block({
  title,
  side,
  onChange,
  connected,
  resellers = false,
}: {
  title: string;
  side: Side;
  onChange: (side: Side) => void;
  connected: boolean;
  resellers?: boolean;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-semibold text-ink">{title}</legend>
      <Select
        name={`${title}-mode`}
        aria-label={`${title}: how to change the price`}
        value={side.mode}
        onChange={(event) => onChange({ ...side, mode: event.target.value as Mode })}
      >
        <option value="leave">Leave as is</option>
        <option value="provider" disabled={!connected}>
          {connected ? "Provider price plus" : "Provider price plus (no provider connected)"}
        </option>
        <option value="plus">Today&apos;s price plus</option>
        <option value="minus">Today&apos;s price minus</option>
        <option value="set">Set to</option>
        {resellers ? <option value="same">Same as customers</option> : null}
      </Select>
      {takesAmount(side.mode) ? (
        <div className="flex items-start gap-2">
          <Input
            name={`${title}-amount`}
            aria-label={`${title}: amount`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="Amount"
            mono
            wrapperClassName="flex-1"
            value={side.amount}
            onChange={(event) => onChange({ ...side, amount: event.target.value })}
            error={
              side.amount.trim() && parseStrictAmount(side.amount) === null
                ? "Enter a number, for example 20."
                : undefined
            }
          />
          {side.mode === "set" ? null : (
            <SegmentedControl
              label={`${title}: amount is in`}
              value={side.unit}
              onChange={(unit) => onChange({ ...side, unit })}
              options={[
                { value: "naira", label: "₦" },
                { value: "percent", label: "%" },
              ]}
              className="h-12 shrink-0 items-stretch"
            />
          )}
        </div>
      ) : null}
    </fieldset>
  );
}
