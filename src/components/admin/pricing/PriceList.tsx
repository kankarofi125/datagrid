"use client";

import { PRICE_COLUMNS, PriceRow, type RowActions } from "@/components/admin/pricing/PriceRow";
import type { Change, Drafts } from "@/components/admin/pricing/drafts";
import { count, fullName, ITEM_NOUN, NETWORK_DOT } from "@/components/admin/pricing/words";
import { Switch } from "@/components/admin/tables";
import { AdminPanel } from "@/components/admin/ui";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import type { PriceItem, PricingPage } from "@/lib/pricing/rules";

/** One panel of prices, with its column headings from `lg`. */
export function PriceList({
  page,
  group,
  items,
  total,
  drafts,
  changes,
  now,
  actions,
  onGroupSwitch,
}: {
  page: PricingPage;
  /** The network or cable company these belong to. */
  group?: PricingPage["groups"][number];
  /** The ones listed. */
  items: PriceItem[];
  /** How many the group holds, listed or not. */
  total: number;
  drafts: Drafts;
  changes: Change[];
  now: number;
  actions: RowActions;
  onGroupSwitch: (group: PricingPage["groups"][number]) => void;
}) {
  return (
    <AdminPanel
      flush
      // `clip` instead of `hidden`, so the column names can stay under the top bar.
      className="overflow-clip!"
      title={
        group ? (
          <span className="flex items-center gap-2">
            {group.service === "DATA" ? (
              <span aria-hidden className={cn("h-3 w-3 rounded-[4px]", NETWORK_DOT[group.id] ?? "bg-moss")} />
            ) : (
              <Icon name="tv" size={17} />
            )}
            {group.name}
          </span>
        ) : undefined
      }
      description={
        group
          ? `${count(total, ITEM_NOUN[group.service])}${group.on ? "" : " · Customers cannot buy these now"}`
          : undefined
      }
      actions={
        group ? (
          <Switch
            checked={group.on}
            onChange={() => onGroupSwitch(group)}
            label={`All ${group.name} ${group.service === "DATA" ? "data" : "packages"} on sale`}
            showState
          />
        ) : undefined
      }
    >
      <div
        aria-hidden
        className={cn(
          "sticky top-16 z-10 hidden border-b border-line bg-well px-5 py-2 text-xs font-semibold text-ink/72 lg:grid",
          PRICE_COLUMNS
        )}
      >
        <span>Item</span>
        <span>Provider price</span>
        <span>Customers pay</span>
        <span>Resellers pay</span>
        <span>On sale</span>
      </div>
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <PriceRow
            key={item.id}
            item={item}
            name={fullName(page, item)}
            draft={drafts[item.id]}
            change={changes.find((c) => c.item.id === item.id)}
            editable={page.canEditPrices}
            checkedAt={page.prices.checkedAt}
            now={now}
            actions={actions}
          />
        ))}
      </ul>
    </AdminPanel>
  );
}
