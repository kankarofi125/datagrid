"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Squares } from "@/components/ui/Squares";
import { cn } from "@/lib/cn";
import { clockText, LOCK_SECONDS } from "@/lib/pin-feedback";

/** The time a lock has left. The four squares of the mark go out one by one. */
export function LockClock({ seconds, className }: { seconds: number; className?: string }) {
  // Where the lock began is not known on a later visit: all four start lit for the time left.
  const [whole] = useState(() => LOCK_SECONDS.find((length) => length >= seconds) ?? seconds);
  const lit = Math.min(4, Math.max(0, Math.ceil((4 * seconds) / whole))) as 0 | 1 | 2 | 3 | 4;
  return (
    <div
      role="timer"
      aria-label={`Locked for ${clockText(seconds)}`}
      className={cn("flex w-full items-center justify-between gap-4 rounded-card bg-well p-5 text-left text-ink", className)}
    >
      <div aria-hidden="true" className="min-w-0">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink/65">
          <Icon name="lock" size={15} />
          Locked for
        </p>
        <p className={cn("num display mt-1 leading-none", seconds >= 3600 ? "text-[34px]" : "text-[44px]")}>
          {clockText(seconds)}
        </p>
      </div>
      <Squares lit={lit} className="text-[52px]" />
    </div>
  );
}

/** In place of the PIN boxes or pad while the account is locked: the time left, and the way out. */
export function PinLocked({
  seconds,
  heading,
  resetting,
  onReset,
  children,
}: {
  seconds: number;
  /** For places without a title of their own. */
  heading?: ReactNode;
  /** The reset code is being sent. */
  resetting?: boolean;
  onReset: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="rise-group flex flex-col items-center gap-4 text-center">
      <LockClock seconds={seconds} />
      {heading}
      <div className="flex w-full flex-col gap-2">
        <Button variant="secondary" size="lg" fullWidth loading={resetting} onClick={onReset}>
          {resetting ? "Sending code…" : "Reset PIN now"}
        </Button>
        <p className="text-[13px] text-ink/65">A new PIN opens your account right away.</p>
      </div>
      {children}
    </div>
  );
}

/** Offered after the second wrong PIN, because the next one locks the account. */
export function LastTry({ resetting, onReset }: { resetting?: boolean; onReset: () => void }) {
  return (
    <div className="rise flex flex-wrap items-center gap-x-3 gap-y-3 rounded-[18px] bg-warning-soft p-3.5 text-left">
      <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-card text-warning">
        <Icon name="lock" size={19} />
      </span>
      <p className="min-w-40 flex-1 text-[13px] leading-snug text-ink/75">
        <strong className="block text-sm font-bold text-ink">Not sure of your PIN?</strong>
        Reset it now, before your account locks.
      </p>
      <Button type="button" variant="secondary" loading={resetting} onClick={onReset} className="grow">
        {resetting ? "Sending code…" : "Reset PIN"}
      </Button>
    </div>
  );
}
