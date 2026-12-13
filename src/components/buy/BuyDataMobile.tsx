"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Picker } from "@/components/ui/Picker";
import { Sheet } from "@/components/ui/Sheet";
import { PinPad } from "@/components/buy/PinPad";
import { StatusTrail } from "@/components/buy/StatusTrail";
import { ReceiptCard } from "@/components/buy/ReceiptCard";
import {
  formatPhoneDisplay,
  NETWORK_COLORS,
  NETWORK_LABELS,
  networkBadgeStyle,
} from "@/lib/phone";
import { formatNaira } from "@/lib/money";
import { isPinDenied } from "@/lib/pin-feedback";
import { cn } from "@/lib/cn";
import { HeroEnter, Reveal } from "@/components/motion/Reveal";
import type { BuyDataState, TypeFilter } from "@/hooks/useBuyData";
import { RecipientPicker } from "@/components/services/RecipientPicker";

export function BuyDataMobile(s: BuyDataState) {
  return (
    <div className="space-y-4 px-3.5 pb-6 pt-4 sm:px-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <HeroEnter delay={0}>
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green">
              Data bundles
            </p>
          </HeroEnter>
          <HeroEnter delay={50}>
            <h1 className="font-display mt-0.5 text-[1.75rem] text-ink">BUY DATA.</h1>
          </HeroEnter>
        </div>
        {s.balance != null && (
          <HeroEnter delay={80}>
            <Link
              href="/wallet?action=fund"
              className="surface surface-interactive inline-flex items-center gap-2 px-3 py-2 text-right"
            >
              <div>
                <p className="font-mono-num text-[9px] uppercase tracking-wider text-ink/50">
                  Wallet
                </p>
                <p className="font-mono-num text-sm font-semibold tabular-nums text-green">
                  {formatNaira(s.balance)}
                </p>
              </div>
            </Link>
          </HeroEnter>
        )}
      </div>

      <Reveal delay={100}>
        <div className="surface p-4 sm:p-5">
          <BuyDataFormBody s={s} compact />
        </div>
      </Reveal>
    </div>
  );
}

export function BuyDataFormBody({
  s,
  compact,
}: {
  s: BuyDataState;
  compact?: boolean;
}) {
  const visible = s.selected;
  const insufficient =
    s.balance != null && visible != null && s.balance < visible.retailPrice;

  return (
    <form
      className="space-y-4 sm:space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        s.openConfirm();
      }}
    >
      {s.beneficiaries.length > 0 && (
        <div>
          <p className="font-mono-num mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
            Saved lines
          </p>
          <div className="no-scrollbar -mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
            {s.beneficiaries.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => b.phone && s.setPhone(b.phone)}
                className="pressable min-h-11 shrink-0 snap-start rounded-xl border border-line bg-paper/75 px-3 py-2 text-left transition hover:border-green/40"
              >
                <p className="text-xs font-semibold text-ink">{b.label}</p>
                <p className="font-mono-num text-[11px] text-ink/55">{b.phone}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      <RecipientPicker
        value={s.phone}
        onChange={s.setPhone}
        selfPhone={s.selfPhone}
      />
      {s.network && (
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
          style={networkBadgeStyle(s.network)}
        >
          <span
            className="pulse-dot h-2 w-2 rounded-full"
            style={{ backgroundColor: NETWORK_COLORS[s.network] }}
          />
          {NETWORK_LABELS[s.network]} detected
        </span>
      )}

      <div>
        <p className="font-mono-num mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
          Plan type
        </p>
        <div
          className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5"
          role="group"
          aria-label="Filter plans by type"
        >
          {(["ALL", "SME", "CG", "SME2", "GIFTING"] as TypeFilter[]).map((t) => {
            const active = s.typeFilter === t;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={active}
                onClick={() => s.setTypeFilter(t)}
                className={cn(
                  "pressable font-mono-num min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold tracking-wide transition",
                  active
                    ? "border-green-deep bg-green-deep text-paper shadow-[0_6px_16px_-10px_rgba(10,46,34,.8)]"
                    : "border-line bg-paper/80 text-ink/68 hover:border-green/40"
                )}
              >
                {t === "ALL" ? "All" : t}
              </button>
            );
          })}
        </div>
      </div>

      <Picker
        label={`Plan · ${s.filtered.length} available`}
        value={visible?.id || ""}
        placeholder="Select a plan…"
        options={s.filtered.map((p) => ({
          value: p.id,
          label: p.name,
          meta: `${p.type} · ${p.validityDays} days validity`,
          price: formatNaira(p.retailPrice),
        }))}
        onChange={(id) => {
          const p = s.filtered.find((x) => x.id === id) || null;
          s.setSelected(p);
        }}
        hint={
          visible
            ? `${visible.type} · ${visible.validityDays} days validity`
            : "Choose a plan to see the price"
        }
      />

      {compact && visible && (
        <div className="rounded-xl border border-line bg-paper/85 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-ink/60">Total to pay</span>
            <span className="font-mono-num text-base font-bold text-green tabular-nums">
              {formatNaira(visible.retailPrice)}
            </span>
          </div>
          {s.balance != null && (
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-line/70 pt-1.5 text-xs">
              <span className="text-ink/55">Balance after</span>
              <span
                className={cn(
                  "font-mono-num font-semibold tabular-nums",
                  insufficient ? "text-danger" : "text-ink/80"
                )}
              >
                {insufficient
                  ? "Insufficient — fund wallet"
                  : formatNaira(Math.max(0, s.balance - visible.retailPrice))}
              </span>
            </div>
          )}
        </div>
      )}

      {s.error && !s.open && (
        <p
          className="rounded-xl border border-danger/20 bg-danger/[0.06] px-3.5 py-2.5 text-sm text-danger"
          role="alert"
        >
          {s.error}{" "}
          {s.error.toLowerCase().includes("fund") && (
            <Link href="/wallet?action=fund" className="font-semibold underline">
              Open wallet
            </Link>
          )}
          {s.error.toLowerCase().includes("pin") && (
            <Link href="/settings" className="font-semibold underline">
              Settings
            </Link>
          )}
        </p>
      )}

      <div className="pt-1">
        <Button
          type="submit"
          fullWidth
          size="lg"
          disabled={!visible || !s.local}
        >
          Continue
          {visible && (
            <span className="font-mono-num">
              · {formatNaira(visible.retailPrice, { compact: true })}
            </span>
          )}
        </Button>
      </div>
    </form>
  );
}

export function BuyDataConfirmSheet({ s }: { s: BuyDataState }) {
  const pinDenied = s.status === "failed" && isPinDenied(s.error);

  return (
    <Sheet
      open={s.open}
      onClose={s.closeSheet}
      title={s.status === "delivered" ? "RECEIPT" : "CONFIRM WITH PIN"}
      className="lg:max-w-md"
    >
      {s.status === "delivered" && s.orderRef && s.selected ? (
        <ReceiptCard
          orderRef={s.orderRef}
          service="DATA"
          status={s.txStatus}
          amount={s.selected.retailPrice}
          phone={s.local}
          networkCode={s.network}
          planName={s.selected.name}
          ussdHint={s.ussdHint}
          celebrate
          onClose={s.goToReceipt}
        />
      ) : (
        <div className="space-y-4">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between border-b border-line py-2">
              <dt className="text-ink/55">Number</dt>
              <dd className="font-mono-num">
                {s.local ? formatPhoneDisplay(s.local) : "—"}
              </dd>
            </div>
            <div className="flex justify-between border-b border-line py-2">
              <dt className="text-ink/55">Plan</dt>
              <dd>{s.selected?.name}</dd>
            </div>
            <div className="flex justify-between border-b border-line py-2">
              <dt className="text-ink/55">Price</dt>
              <dd className="font-mono-num text-lg font-semibold text-green">
                {s.selected && formatNaira(s.selected.retailPrice)}
              </dd>
            </div>
            {s.balance != null && s.selected && (
              <div className="flex justify-between border-b border-line py-2">
                <dt className="text-ink/55">Balance after</dt>
                <dd className="font-mono-num">
                  {formatNaira(Math.max(0, s.balance - s.selected.retailPrice))}
                </dd>
              </div>
            )}
          </dl>
          <p className="font-mono-num text-center text-[11px] tracking-widest text-ink/45">
            TRANSACTION PIN
          </p>
          <p className="text-center text-xs text-ink/50">
            {s.status === "processing"
              ? "Processing…"
              : "Enter your 4-digit PIN — payment starts automatically"}
          </p>
          <PinPad
            value={s.pin}
            onChange={s.setPin}
            onDeniedReset={s.resetPinDenial}
            onComplete={(full) => s.pay(full)}
            disabled={s.pending || s.status === "processing"}
            denied={pinDenied}
          />
          {!pinDenied && (
            <div className="surface p-3">
              <StatusTrail
                steps={s.trail}
                activeStatus={
                  s.status === "processing"
                    ? "PROCESSING"
                    : s.status === "failed"
                      ? "FAILED"
                      : "PENDING"
                }
              />
            </div>
          )}
          {s.error && !pinDenied && (
            <p className="text-sm text-danger" role="alert">
              {s.error}
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}
