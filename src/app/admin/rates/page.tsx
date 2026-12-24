"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { wholesalerLabel } from "@/components/admin/format";
import { AdjustPricesSheet } from "@/components/admin/pricing/AdjustPricesSheet";
import { readDraft, type Change } from "@/components/admin/pricing/drafts";
import { PriceList } from "@/components/admin/pricing/PriceList";
import { PricesSkeleton } from "@/components/admin/pricing/PricesSkeleton";
import { SaveBar } from "@/components/admin/pricing/SaveBar";
import { usePricing } from "@/components/admin/pricing/usePricing";
import {
  checkedText,
  isOff,
  ITEM_NOUN,
  needsAttention,
  NETWORK_DOT,
} from "@/components/admin/pricing/words";
import {
  ChipFilter,
  ConfirmDialog,
  FilterBar,
  LoadError,
  Notice,
  SearchForm,
  Switch,
  type ConfirmRequest,
} from "@/components/admin/tables";
import { EmptyState, SegmentedControl } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import {
  SERVICE_NAMES,
  SERVICES,
  type PricingPage,
  type ServiceCode,
} from "@/lib/pricing/rules";

const SERVICE_GLYPH: Record<ServiceCode, GlyphName> = {
  DATA: "data",
  AIRTIME: "airtime",
  CABLE: "cable",
  ELECTRICITY: "electricity",
  EXAM_PIN: "pins",
  IDENTITY: "identity",
};

const SERVICE_HELP: Partial<Record<ServiceCode, string>> = {
  AIRTIME: "Prices are for every ₦100 of airtime. 98 means ₦1,000 of airtime costs ₦980.",
  ELECTRICITY: "A service charge is added on top of every payment. 0 means none.",
};

/** Providers publish no list for these. */
const LEARNED_FROM_ORDERS: readonly ServiceCode[] = ["AIRTIME", "ELECTRICITY", "IDENTITY"];

type Status = "all" | "attention" | "off";

/** `ids` is fixed when the filter is chosen, so a row does not vanish as it is switched. */
type Filter = { status: Status; ids: Set<string> | null };

const EVERYTHING: Filter = { status: "all", ids: null };

export default function AdminPricesPage() {
  const pricing = usePricing();
  const { page, changes, drafts, type, tidy, flip } = pricing;

  const [service, setService] = useState<ServiceCode>("DATA");
  const [group, setGroup] = useState("all");
  const [filter, setFilter] = useState(EVERYTHING);
  const [query, setQuery] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [ask, setAsk] = useState<ConfirmRequest | null>(null);
  const tabs = useRef<HTMLDivElement>(null);

  const ready = page !== null;
  useEffect(() => {
    const strip = tabs.current?.firstElementChild;
    const tab = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!strip || !tab) return;
    const box = strip.getBoundingClientRect();
    const own = tab.getBoundingClientRect();
    if (own.left < box.left) strip.scrollLeft -= box.left - own.left + 4;
    else if (own.right > box.right) strip.scrollLeft += own.right - box.right + 4;
  }, [service, ready]);

  const actions = useMemo(() => ({ type, tidy, flip }), [type, tidy, flip]);

  if (!page) {
    return pricing.loadFailed ? (
      <LoadError
        title="Prices could not load"
        message="Check your connection and try again."
        onRetry={() => void pricing.load()}
      />
    ) : (
      <PricesSkeleton />
    );
  }

  const inService = page.items.filter((i) => i.service === service);
  const groups = page.groups.filter((g) => g.service === service);
  const inGroup = group === "all" ? inService : inService.filter((i) => i.group === group);
  const words = query.trim().toLowerCase();
  const listed = inGroup.filter(
    (item) =>
      (!filter.ids || filter.ids.has(item.id)) &&
      (!words ||
        `${groups.find((g) => g.id === item.group)?.name ?? ""} ${item.name} ${item.detail ?? ""}`
          .toLowerCase()
          .includes(words))
  );
  const searchable = inService.length > 8;
  const narrowed = group !== "all" || filter.status !== "all" || words !== "";

  const showAll = () => {
    setGroup("all");
    setFilter(EVERYTHING);
    setQuery("");
  };
  const open = (next: ServiceCode) => {
    setService(next);
    showAll();
  };
  const choose = (status: Status) => {
    const match = status === "off" ? isOff : needsAttention;
    setFilter(
      status === "all"
        ? EVERYTHING
        : { status, ids: new Set(inService.filter((i) => match(page, i)).map((i) => i.id)) }
    );
  };

  /** Opens the tab of a price that cannot be saved and puts the cursor in it. */
  const fix = ({ item, next }: Change) => {
    open(item.service);
    const typed = drafts[item.id];
    // The reseller field when it is the one that was changed, or the only one that reads badly.
    const reseller = next
      ? next.customer === item.customer && next.reseller !== item.reseller
      : typed && readDraft({ ...typed, reseller: "" }) !== null;
    requestAnimationFrame(() => {
      const input = document.querySelector<HTMLInputElement>(
        `input[data-item="${CSS.escape(item.id)}"][data-price="${reseller ? "reseller" : "customer"}"]`
      );
      input?.scrollIntoView({ block: "center" });
      input?.focus({ preventScroll: true });
    });
  };

  const switchService = () => {
    const name = SERVICE_NAMES[service];
    const id = `service:${service}`;
    if (!page.services[service]) return flip(id, true);
    const what = name === "Cable TV" ? name : name.toLowerCase();
    setAsk({
      title: `Stop selling all ${what}?`,
      message: `Customers cannot buy any ${what} until you switch it on again. Orders already paid for still go through.`,
      confirmLabel: "Switch off",
      tone: "danger",
      onConfirm: () => flip(id, false),
    });
  };

  const switchGroup = (g: PricingPage["groups"][number]) => {
    if (!g.on) return flip(g.id, true);
    const [one] = ITEM_NOUN[g.service];
    setAsk({
      title: `Stop selling all ${g.name} ${g.service === "DATA" ? "data" : "packages"}?`,
      message: `Customers cannot buy any ${g.name} ${one} until you switch it on again. Orders already paid for still go through.`,
      confirmLabel: "Switch off",
      tone: "danger",
      onConfirm: () => flip(g.id, false),
    });
  };

  const attention = inService.filter((i) => needsAttention(page, i)).length;
  const off = inService.filter((i) => isOff(page, i)).length;
  const serviceOn = page.services[service];
  const help = [
    SERVICE_HELP[service],
    LEARNED_FROM_ORDERS.includes(service) && inService.some((i) => i.provider.amount === null)
      ? "The provider's price shows after an order, when the provider reports it."
      : null,
  ]
    .filter(Boolean)
    .join(" ");
  const { connected, checkedAt, silent } = page.prices;

  const notice = pricing.error
    ? { tone: "danger" as const, text: pricing.error }
    : pricing.success
      ? { tone: "success" as const, text: pricing.success }
      : !connected
        ? {
            tone: "info" as const,
            text: "No provider is connected yet, so their prices are not shown. You can still set your own prices.",
          }
        : silent.length > 0
          ? {
              tone: "warning" as const,
              text: `${new Intl.ListFormat("en-GB").format(silent.map(wholesalerLabel))} did not answer the last check. ${silent.length > 1 ? "Their" : "Its"} earlier prices are still shown.`,
            }
          : null;
  // What an action answered stays in view however far down the list it was done.
  const answered = notice?.tone === "danger" || notice?.tone === "success";

  const statusOptions = [
    { value: "all" as const, label: "All" },
    { value: "attention" as const, label: "Needs attention", count: attention },
    { value: "off" as const, label: "Off", count: off },
  ];

  const panels = groups.length
    ? groups
        .filter((g) => group === "all" || g.id === group)
        .map((g) => ({
          group: g,
          items: listed.filter((i) => i.group === g.id),
          total: inService.filter((i) => i.group === g.id).length,
        }))
        .filter((p) => p.items.length > 0 || (!narrowed && p.total === 0))
    : listed.length > 0
      ? [{ group: undefined, items: listed, total: inService.length }]
      : [];

  const bar = page.canEditPrices && changes.length > 0;

  return (
    <div className={cn(bar && "max-lg:pb-40")}>
      <div className="rise-group space-y-gutter">
        <AdminPageHeader
          title="Prices"
          actions={
            connected ? (
              <>
                <span role="status" className="text-xs text-ink/65">
                  {pricing.checking ? "Checking provider prices…" : checkedText(checkedAt, pricing.now)}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="max-lg:h-11"
                  loading={pricing.checking}
                  onClick={pricing.check}
                >
                  {pricing.checking ? null : <Icon name="refresh" size={15} />}
                  Check provider prices
                </Button>
              </>
            ) : null
          }
        />

        {notice ? (
          <Notice
            key={notice.text}
            tone={notice.tone}
            className={cn(
              answered &&
                "sticky top-[calc(env(safe-area-inset-top,0px)+4.25rem)] z-20 shadow-card lg:top-[4.5rem]"
            )}
          >
            {notice.text}
          </Notice>
        ) : null}

        {!page.canEditPrices ? (
          <p className="flex items-start gap-2 text-[13px] text-ink/72">
            <Icon name="lock" size={16} className="mt-0.5 shrink-0" />
            Only a super admin can change prices. You can still switch things on and off.
          </p>
        ) : null}

        <div ref={tabs} className="min-w-0">
          <SegmentedControl
            mode="tab"
            label="Service"
            value={service}
            onChange={open}
            className="flex w-full bg-card! lg:inline-flex lg:w-auto [&>button]:shrink-0 [&>button]:px-4"
            options={SERVICES.map((code) => {
              const problems = page.items.filter(
                (i) => i.service === code && needsAttention(page, i)
              ).length;
              return {
                value: code,
                label: (
                  <>
                    {SERVICE_NAMES[code]}
                    {!page.services[code] ? (
                      <span className="text-xs font-bold">· Off</span>
                    ) : problems > 0 ? (
                      <span className="num rounded-[6px] bg-warning-soft px-1.5 text-[11px] font-bold text-warning">
                        {problems}
                        <span className="sr-only"> need attention</span>
                      </span>
                    ) : null}
                  </>
                ),
              };
            })}
          />
        </div>

        <div key={service} role="tabpanel" aria-label={SERVICE_NAMES[service]} className="space-y-gutter">
          <FilterBar>
            <div className="flex items-center gap-3 px-1">
              <span className="icon-tile shrink-0" aria-hidden>
                <Glyph name={SERVICE_GLYPH[service]} size={24} cut="var(--well)" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{SERVICE_NAMES[service]}</h2>
                <p className="num text-[13px] text-ink/65">
                  {serviceOn ? inService.length - off : 0} of {inService.length} on sale
                  {attention > 0 ? (
                    <>
                      {" · "}
                      <span className="whitespace-nowrap font-medium text-warning">
                        {attention} {attention === 1 ? "needs" : "need"} attention
                      </span>
                    </>
                  ) : null}
                </p>
              </div>
              <Switch
                checked={serviceOn}
                onChange={switchService}
                label={`All ${SERVICE_NAMES[service]} on sale`}
                showState
              />
            </div>
            {!serviceOn ? (
              <p className="mt-2 flex items-start gap-1.5 text-[13px] font-medium text-warning">
                <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
                {SERVICE_NAMES[service]}
                {service === "EXAM_PIN" || service === "IDENTITY"
                  ? " are off. Customers cannot buy any of them until you switch them on."
                  : " is off. Customers cannot buy any of it until you switch it on."}
              </p>
            ) : null}
            {help ? <p className="px-1 text-[13px] text-ink/72">{help}</p> : null}
            <div className="flex min-w-0 flex-col gap-2 min-[100rem]:flex-row min-[100rem]:items-center">
            {groups.length > 0 ? (
              <ChipFilter
                label={service === "DATA" ? "Network" : "Cable company"}
                value={group}
                onChange={setGroup}
                options={[
                  { value: "all", label: "All" },
                  ...groups.map((g) => ({
                    value: g.id,
                    label: (
                      <>
                        {NETWORK_DOT[g.id] ? (
                          <span aria-hidden className={cn("h-2.5 w-2.5 rounded-[3px]", NETWORK_DOT[g.id])} />
                        ) : null}
                        {g.name}
                      </>
                    ),
                  })),
                ]}
              />
            ) : null}
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <SegmentedControl
                label="Show"
                value={filter.status}
                onChange={choose}
                options={statusOptions.map((o) => ({
                  value: o.value,
                  label: (
                    <>
                      {o.label}
                      {o.count != null ? <span className="num font-extrabold">{o.count}</span> : null}
                    </>
                  ),
                }))}
                className="shrink-0 max-lg:hidden"
              />
              {/* Phones: the same choice behind one button, to keep the tools to two rows. */}
              <label
                className={cn(
                  "relative grid h-11 w-11 shrink-0 place-items-center rounded-control focus-within:ring-[3px] focus-within:ring-moss-light/60 lg:hidden",
                  filter.status === "all" ? "bg-well text-ink" : "bg-forest text-white"
                )}
              >
                <Icon name="filter" size={18} />
                <select
                  aria-label="Show"
                  value={filter.status}
                  onChange={(event) => choose(event.target.value as Status)}
                  className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
                >
                  {statusOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                      {o.count != null ? ` (${o.count})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {searchable ? (
                <SearchForm
                  value={query}
                  onChange={setQuery}
                  label={`Search ${ITEM_NOUN[service][1]}`}
                  placeholder="Search"
                  className="min-w-0 flex-1 lg:ml-auto lg:max-w-64"
                />
              ) : null}
              {page.canEditPrices ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className={cn("ml-auto h-11 shrink-0 lg:h-10", searchable && "lg:ml-0")}
                  disabled={listed.length === 0}
                  onClick={() => setAdjusting(true)}
                >
                  Adjust prices
                </Button>
              ) : null}
            </div>
            </div>
            {filter.status !== "all" ? (
              <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink/72 lg:hidden">
                Showing {filter.status === "off" ? "what is off" : "what needs attention"}
                <button
                  type="button"
                  onClick={showAll}
                  className="min-h-11 font-semibold text-moss underline underline-offset-2"
                >
                  Show all
                </button>
              </p>
            ) : null}
          </FilterBar>

          {panels.map((panel) => (
            <PriceList
              key={panel.group?.id ?? service}
              page={page}
              group={panel.group}
              items={panel.items}
              total={panel.total}
              drafts={drafts}
              changes={changes}
              now={pricing.now}
              actions={actions}
              onGroupSwitch={switchGroup}
            />
          ))}
          {panels.length === 0 ? (
            <div className="surface">
              {narrowed ? (
                <EmptyState
                  icon="search"
                  title="Nothing to show"
                  message={`No ${ITEM_NOUN[service][1]} match what you chose.`}
                  action={
                    <Button variant="ghost" onClick={showAll}>
                      Show all
                    </Button>
                  }
                />
              ) : (
                <EmptyState icon="tag" title={`No ${ITEM_NOUN[service][1]} yet`} />
              )}
            </div>
          ) : null}
        </div>
      </div>

      {bar ? (
        <SaveBar
          changes={changes}
          service={service}
          saving={pricing.saving}
          onSave={pricing.save}
          onDiscard={pricing.discard}
          onFix={fix}
        />
      ) : null}

      {adjusting ? (
        <AdjustPricesSheet
          page={page}
          service={service}
          items={listed}
          onFill={pricing.fill}
          onClose={() => setAdjusting(false)}
        />
      ) : null}
      <ConfirmDialog request={ask} onClose={() => setAsk(null)} />
      <ConfirmDialog
        request={
          pricing.confirm
            ? {
                title: "Check these prices",
                message: (
                  <ul className="max-h-[45dvh] space-y-2.5 overflow-y-auto">
                    {pricing.confirm.rows.map((row) => (
                      <li key={row.id}>
                        <span className="block font-semibold text-ink">{row.name}</span>
                        {row.message}
                      </li>
                    ))}
                  </ul>
                ),
                confirmLabel: "Save anyway",
                onConfirm: () => pricing.saveAnyway(pricing.confirm!.sent),
              }
            : null
        }
        onClose={pricing.closeConfirm}
      />
    </div>
  );
}
