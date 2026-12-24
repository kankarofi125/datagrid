"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { useEntrance } from "@/components/buy/useEntrance";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Squares } from "@/components/ui/Squares";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";

export type SummaryRow = { label: string; value?: ReactNode };

/** One tile of a checkout form (Recipient, Plan, Amount…). */
export function FormBlock({
  title,
  aside,
  children,
  className,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("surface min-w-0 space-y-3.5 p-4 lg:p-6", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** In place of a checkout that cannot be used now. */
export function CheckoutUnavailable({
  title,
  text,
  onRetry,
}: {
  title: string;
  text: string;
  onRetry?: () => void;
}) {
  return (
    <div className="px-3 pb-3 lg:px-gutter lg:pb-gutter">
      <div className="surface rise flex max-w-xl flex-col items-start gap-4 p-5 lg:p-7">
        <Squares lit={0} className="text-3xl text-ink" />
        <div>
          <h2 className="display text-2xl text-ink">{title}</h2>
          <p className="mt-2 max-w-sm text-sm text-ink/72">{text}</p>
        </div>
        {onRetry && (
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}

/** Form error. Scrolls itself into view so it is not missed under the mobile bar. */
export function FormError({ message }: { message: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: "nearest" });
  }, [message]);
  if (!message) return null;
  const needsFunds = /insufficient|\bfund\b/i.test(message);
  const needsSettings = !needsFunds && /transaction pin|incorrect pin|wrong pin/i.test(message);
  return (
    <div
      ref={ref}
      role="alert"
      className="rise flex scroll-mb-48 items-start gap-2.5 rounded-[18px] bg-danger-soft px-4 py-3.5 text-sm font-medium text-danger [--i:0]! lg:scroll-mb-6"
    >
      <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
      <p className="min-w-0">
        {message}{" "}
        {needsFunds && (
          <Link href="/wallet?action=fund" className="font-bold underline">
            Add money
          </Link>
        )}
        {needsSettings && (
          <Link href="/settings" className="font-bold underline">
            Open settings
          </Link>
        )}
      </p>
    </div>
  );
}

/** The name returned by a meter / smartcard check. */
export function VerifiedName({
  label,
  name,
  reference,
}: {
  label: string;
  name: string;
  reference: string;
}) {
  return (
    <div role="status" className="rise flex items-center gap-3 rounded-[18px] bg-success-soft px-4 py-3.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-success text-card">
        <Icon name="check" size={20} strokeWidth={3} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-success">{label}</p>
        <p className="break-words text-base font-bold leading-6 text-ink">{name}</p>
        <p className="num truncate text-xs text-ink/72">{reference}</p>
      </div>
    </div>
  );
}

/**
 * The order as it builds up: what, to whom, how much, what is left. A forest tile.
 * `children` is the pay button, the one amber thing on the page.
 */
export function SummaryTile({
  title,
  rows,
  total,
  balance,
  note,
  children,
}: {
  title: string;
  rows: SummaryRow[];
  total: number;
  balance: number | null;
  note?: string;
  children: ReactNode;
}) {
  const insufficient = balance != null && total > 0 && balance < total;
  // On first load the warning arrives with the summary around it.
  const warningArrives = useEntrance(insufficient ? "low" : "enough", { first: false });
  const amount = formatNaira(total);

  return (
    <div className="forest-card grid-mark flex min-h-[26rem] flex-col p-6 xl:p-7">
      <p className="display break-words text-[26px]">{title}</p>
      <dl className="mt-4 divide-y divide-line text-sm">
        {rows
          .filter((row) => row.value)
          .map((row) => (
            <div key={row.label} className="rise flex items-start justify-between gap-4 py-2.5 [--i:0]!">
              <dt className="shrink-0 text-ink/65">{row.label}</dt>
              <dd className="num min-w-0 break-words text-right font-semibold">{row.value}</dd>
            </div>
          ))}
      </dl>

      <div className="mt-auto pt-6">
        <p
          className={cn(
            "num display whitespace-nowrap",
            amount.length > 11 ? "text-[34px] xl:text-[40px]" : "text-[44px] xl:text-[52px]",
            total <= 0 && "text-ink/45"
          )}
        >
          {amount}
        </p>
        <dl className="mt-3 space-y-1 text-[13px]">
          {balance != null && (
            <>
              <div className="flex justify-between gap-4">
                <dt className="text-ink/65">Wallet balance</dt>
                <dd className="num font-semibold">{formatNaira(balance)}</dd>
              </div>
              {total > 0 && !insufficient && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink/65">Balance after purchase</dt>
                  <dd className="num font-semibold">{formatNaira(balance - total)}</dd>
                </div>
              )}
            </>
          )}
        </dl>
        {insufficient && (
          <div
            className={cn(
              "mt-3 flex flex-wrap items-center justify-between gap-3 rounded-control bg-warning-soft px-3.5 py-2",
              warningArrives && "rise"
            )}
          >
            <p className="py-1 text-[13px] font-semibold text-warning">
              You need <span className="num">{formatNaira(total - balance!)}</span> more
            </p>
            <ButtonLink href="/wallet?action=fund" variant="inverse" size="sm" className="h-11 lg:h-9">
              Add money
            </ButtonLink>
          </div>
        )}
        <div className="mt-4">{children}</div>
        {note && <p className="mt-3 text-center text-xs text-ink/65">{note}</p>}
      </div>
    </div>
  );
}

/** Phones: the total and the pay button, fixed at the very bottom. The dock steps aside. */
export function PayBar({
  total,
  note,
  noteTone,
  addMoney,
  children,
}: {
  total: number;
  note?: string;
  noteTone?: "danger";
  addMoney?: boolean;
  children: ReactNode;
}) {
  return (
    // preventDefault keeps a focused input focused, so the tap is not lost when the keyboard is up.
    <div
      data-paybar
      onMouseDown={(event) => event.preventDefault()}
      className="on-forest fixed inset-x-0 bottom-0 z-30 rounded-t-card bg-forest px-4 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pt-3 shadow-lift lg:hidden"
    >
      <div className="mx-auto flex max-w-lg md:max-w-3xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="num display truncate text-[26px] leading-8">{formatNaira(total)}</p>
          {note && (
            <p className={cn("line-clamp-2 text-xs leading-4", noteTone === "danger" ? "font-semibold text-danger" : "text-ink/65")}>
              {note}
              {addMoney && (
                <>
                  {" · "}
                  {/* The padding makes the link a thumb-sized target without moving the line. */}
                  <Link href="/wallet?action=fund" className="-my-4 inline-block py-4 font-bold text-ink underline">
                    Add money
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
        <div className="w-[44%] max-w-52 shrink-0">{children}</div>
      </div>
    </div>
  );
}

/**
 * Checkout page: the choices on the left, the order on a forest tile on the right (lg+);
 * on phones the choices stack and the total sits in a bar at the bottom.
 */
export function CheckoutLayout({
  onSubmit,
  children,
  service,
  rows,
  total,
  balance,
  disabled,
  disabledHint,
  error,
}: {
  onSubmit: () => void;
  children: ReactNode;
  service: string;
  rows: SummaryRow[];
  total: number;
  balance: number | null;
  disabled: boolean;
  disabledHint?: string;
  error: string | null;
}) {
  const insufficient = balance != null && total > 0 && balance < total;

  return (
    <form
      className="px-3 pb-8 lg:px-gutter lg:pb-gutter"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="bento grid-cols-1 lg:grid-cols-12">
        <div className="rise-group min-w-0 space-y-gutter lg:col-span-7 xl:col-span-8">
          {children}
          <FormError message={error} />
        </div>

        <aside
          aria-label="Order summary"
          className="hidden min-w-0 self-start lg:sticky lg:top-20 lg:col-span-5 lg:block xl:col-span-4"
        >
          {/* The inner part moves; the sticky tile itself stays put. */}
          <div className="rise [--i:1]">
            <SummaryTile
              title={service}
              rows={rows}
              total={total}
              balance={balance}
              note={
                disabled && disabledHint
                  ? disabledHint
                  : "You confirm with your PIN. Failed orders are refunded to your wallet."
              }
            >
              <Button type="submit" size="lg" fullWidth disabled={disabled}>
                Continue
              </Button>
            </SummaryTile>
          </div>
        </aside>
      </div>

      <PayBar
        total={total}
        note={
          insufficient
            ? `You need ${formatNaira(total - balance!)} more`
            : disabled
              ? disabledHint
              : balance != null
                ? `Balance after ${formatNaira(balance - total)}`
                : undefined
        }
        noteTone={insufficient ? "danger" : undefined}
        addMoney={insufficient}
      >
        <Button type="submit" size="lg" fullWidth disabled={disabled}>
          Continue
        </Button>
      </PayBar>
    </form>
  );
}
