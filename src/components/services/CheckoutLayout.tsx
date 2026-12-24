"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { useEntrance } from "@/components/buy/useEntrance";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";

export type SummaryRow = { label: string; value?: ReactNode };

/** One titled block of a checkout form (Recipient, Plan, Amount…). */
export function FormBlock({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="surface min-w-0 space-y-4 p-4 sm:p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink lg:text-base">
          {title}
        </h2>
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
    <div className="px-3.5 pb-8 pt-4 sm:px-5 lg:px-7 lg:pt-5 xl:px-9">
      <div className="surface rise flex max-w-6xl flex-col items-center px-5 py-12 text-center">
        <span className="icon-tile">
          <Icon name="alert" size={20} />
        </span>
        <h2 className="mt-3 text-base font-semibold text-ink">{title}</h2>
        <p className="mt-1 max-w-sm text-sm text-ink/65">{text}</p>
        {onRetry && (
          <Button variant="secondary" className="mt-4" onClick={onRetry}>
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
      className="rise flex scroll-mb-48 items-start gap-2.5 rounded-control bg-danger-soft px-3.5 py-3 text-sm text-danger [--i:0]! lg:scroll-mb-6"
    >
      <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
      <p className="min-w-0">
        {message}{" "}
        {needsFunds && (
          <Link href="/wallet?action=fund" className="font-semibold underline">
            Add money
          </Link>
        )}
        {needsSettings && (
          <Link href="/settings" className="font-semibold underline">
            Open settings
          </Link>
        )}
      </p>
    </div>
  );
}

/** Green confirmation of the name returned by a meter / smartcard check. */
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
    <div
      role="status"
      className="rise flex items-center gap-3 rounded-control border border-success/30 bg-success-soft px-4 py-3.5"
    >
      <Icon name="check-circle" size={24} className="shrink-0 text-success" />
      <div className="min-w-0">
        <p className="text-xs font-medium text-success">{label}</p>
        <p className="truncate text-base font-semibold text-ink">{name}</p>
        <p className="num truncate text-xs text-ink/65">{reference}</p>
      </div>
    </div>
  );
}

/** Fixed bar above the app's bottom tab bar (phones only). */
export function MobileActionBar({
  total,
  note,
  noteTone,
  children,
}: {
  total: number;
  note?: string;
  noteTone?: "danger";
  children: ReactNode;
}) {
  return (
    // The tab bar hides while the keyboard is up (globals.css), so this drops to the
    // bottom too. preventDefault keeps the input focused so the tap is not lost.
    <div
      onMouseDown={(event) => event.preventDefault()}
      className="fixed inset-x-0 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom,0px))] z-30 border-t border-line bg-card px-4 pb-6 pt-3 shadow-lift lg:hidden pointer-coarse:[body:has(:is(textarea,input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=submit])):focus)_&]:bottom-0 pointer-coarse:[body:has(:is(textarea,input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=submit])):focus)_&]:pb-3"
    >
      <div className="mx-auto flex max-w-xl items-center gap-4">
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "truncate text-xs",
              noteTone === "danger" ? "font-medium text-danger" : "text-ink/65"
            )}
          >
            {note || "Total"}
          </p>
          <p className="num truncate text-xl font-bold leading-7 text-ink">
            {formatNaira(total)}
          </p>
        </div>
        <div className="w-[46%] max-w-52 shrink-0">{children}</div>
      </div>
    </div>
  );
}

/**
 * Checkout page: form blocks left, sticky order summary right (lg+);
 * one column with a fixed total + Continue bar on phones.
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
  // On first load the warning arrives with the summary around it.
  const warningArrives = useEntrance(insufficient ? "low" : "enough", { first: false });

  return (
    <form
      className="px-3.5 pb-28 pt-4 sm:px-5 lg:px-7 lg:pb-8 lg:pt-5 xl:px-9"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="grid max-w-6xl grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="rise-group min-w-0 space-y-4 lg:col-span-7">
          {children}
          <FormError message={error} />
        </div>

        <aside
          aria-label="Order summary"
          className="surface min-w-0 self-start overflow-hidden lg:sticky lg:top-20 lg:col-span-5"
        >
          {/* The inner part moves; the sticky card itself stays put. */}
          <div className="rise [--i:1]">
            <div className="px-4 pb-1 pt-4 sm:px-5 lg:px-6 lg:pt-5">
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink lg:text-base">
                Order summary
              </h2>
              <dl className="mt-2 divide-y divide-line text-[13px]">
                {[{ label: "Service", value: service }, ...rows].map((row) => (
                  <div key={row.label} className="flex items-start justify-between gap-4 py-2.5">
                    <dt className="shrink-0 text-ink/65">{row.label}</dt>
                    <dd
                      className={cn(
                        "num min-w-0 break-words text-right font-semibold",
                        row.value ? "text-ink" : "text-ink/60"
                      )}
                    >
                      {row.value || "Not set"}
                    </dd>
                  </div>
                ))}
                {balance != null && (
                  <>
                    <div className="flex justify-between gap-4 py-2.5">
                      <dt className="text-ink/65">Wallet balance</dt>
                      <dd className="num font-semibold text-ink">{formatNaira(balance)}</dd>
                    </div>
                    {total > 0 && !insufficient && (
                      <div className="flex justify-between gap-4 py-2.5">
                        <dt className="text-ink/65">Balance after purchase</dt>
                        <dd className="num font-semibold text-ink">
                          {formatNaira(balance - total)}
                        </dd>
                      </div>
                    )}
                  </>
                )}
              </dl>
              {insufficient && (
                <div
                  className={cn(
                    "mb-3 mt-1 flex flex-wrap items-center justify-between gap-3 rounded-control bg-warning-soft px-3.5 py-3",
                    warningArrives && "rise"
                  )}
                >
                  <p className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-warning">
                    <Icon name="alert" size={16} className="shrink-0" />
                    <span>
                      You need <span className="num">{formatNaira(total - balance!)}</span> more
                    </span>
                  </p>
                  <ButtonLink href="/wallet?action=fund" variant="secondary" size="sm" className="h-11 lg:h-9">
                    Add money
                  </ButtonLink>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 bg-forest px-4 py-4 text-white sm:px-5 lg:px-6">
              <p className="text-sm font-medium text-moss-light">Total</p>
              <p className="num text-2xl font-bold">{formatNaira(total)}</p>
            </div>

            <div className="space-y-2 px-4 py-4 sm:px-5 lg:px-6">
              <div className="hidden lg:block">
                <Button type="submit" size="lg" fullWidth disabled={disabled}>
                  Continue
                </Button>
              </div>
              <p className="text-center text-xs text-ink/65">
                {disabled && disabledHint
                  ? disabledHint
                  : "You confirm with your PIN. Failed orders are refunded to your wallet."}
              </p>
            </div>
          </div>
        </aside>
      </div>

      <MobileActionBar
        total={total}
        note={insufficient ? "Balance too low" : disabled ? disabledHint : undefined}
        noteTone={insufficient ? "danger" : undefined}
      >
        <Button type="submit" size="lg" fullWidth disabled={disabled}>
          Continue
        </Button>
      </MobileActionBar>
    </form>
  );
}
