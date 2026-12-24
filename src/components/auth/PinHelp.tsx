"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { clockText, LOCK_SECONDS } from "@/lib/pin-feedback";

const R = 58;
const AROUND = 2 * Math.PI * R;

/** The time a lock has left, in a ring that empties. */
export function LockClock({ seconds, className }: { seconds: number; className?: string }) {
  const gradient = useId();
  // Where the lock began is not known on a later visit: the ring starts full for the time left.
  const [whole] = useState(() => LOCK_SECONDS.find((length) => length >= seconds) ?? seconds);
  return (
    <div role="timer" aria-label={`Locked for ${clockText(seconds)}`} className={cn("relative size-36", className)}>
      <svg aria-hidden="true" viewBox="0 0 132 132" className="size-full -rotate-90">
        <defs>
          <linearGradient id={gradient} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--brand-bright)" />
            <stop offset="0.4" stopColor="var(--brand)" />
            <stop offset="1" stopColor="var(--forest-text)" />
          </linearGradient>
        </defs>
        <circle cx="66" cy="66" r={R} fill="none" strokeWidth="7" className="stroke-line" />
        <circle
          cx="66"
          cy="66"
          r={R}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          stroke={`url(#${gradient})`}
          strokeDasharray={AROUND}
          strokeDashoffset={AROUND * (1 - Math.min(1, seconds / whole))}
          className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
        />
      </svg>
      <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-ink">
        <Icon name="lock" size={20} className="text-ink/65" />
        <span className={cn("num font-bold tracking-[-0.02em]", seconds >= 3600 ? "text-xl" : "text-[28px] leading-none")}>
          {clockText(seconds)}
        </span>
      </div>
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
    <div className="rise flex flex-wrap items-center gap-x-3 gap-y-3 rounded-card border border-warning/25 bg-warning-soft p-3.5 text-left">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-warning">
        <Icon name="lock" size={19} />
      </span>
      <p className="min-w-40 flex-1 text-[13px] leading-snug text-ink/75">
        <strong className="block text-sm font-semibold text-ink">Not sure of your PIN?</strong>
        Reset it now, before your account locks.
      </p>
      <Button type="button" variant="secondary" loading={resetting} onClick={onReset} className="grow">
        {resetting ? "Sending code…" : "Reset PIN"}
      </Button>
    </div>
  );
}
