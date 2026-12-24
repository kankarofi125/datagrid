"use client";

import { useEffect, useRef, useState } from "react";
import { LastTry, PinLocked } from "@/components/auth/PinHelp";
import { PinReset } from "@/components/auth/PinReset";
import { DigitField } from "@/components/ui/DigitField";
import { Icon } from "@/components/ui/Icon";
import { usePinRefusal } from "@/hooks/usePinRefusal";
import { cn } from "@/lib/cn";
import type { PinProblem } from "@/lib/pin-feedback";

/**
 * The transaction PIN inside a form: the boxes, what went wrong with the last PIN, the
 * lock and the reset, all in the same spot so the rest of the form keeps what was typed.
 * Sits inside a <form>, so it must not add one.
 */
export function PinField({
  label,
  hint,
  value,
  onChange,
  problem,
  onResetDone,
  autoFocus,
  className,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  /** Why the last PIN was refused. A new object for every refusal. */
  problem: PinProblem | null;
  /** A new PIN was saved: forget the refusal. */
  onResetDone: () => void;
  autoFocus?: boolean;
  className?: string;
}) {
  const [resetting, setResetting] = useState(false);
  const [saved, setSaved] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const changeRef = useRef(onChange);
  const { current, seconds, locked, lastTry } = usePinRefusal(problem);

  useEffect(() => {
    changeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!problem) return;
    changeRef.current("");
    rootRef.current?.scrollIntoView({ block: "nearest" });
  }, [problem]);

  function startReset() {
    onChange("");
    setSaved(false);
    setResetting(true);
  }

  return (
    <div ref={rootRef} className={cn("scroll-mb-24 scroll-mt-4 lg:scroll-mb-4", className)}>
      {resetting ? (
        <div className="rounded-card border border-line bg-card p-4">
          <PinReset
            hasPin
            onDone={() => {
              setSaved(true);
              setResetting(false);
              onResetDone();
            }}
            onCancel={() => setResetting(false)}
          />
        </div>
      ) : current && locked ? (
        <div className="py-1">
          <PinLocked
            seconds={seconds}
            onReset={startReset}
            heading={
              <div role="alert">
                <p className="text-[15px] font-semibold text-ink">Account locked</p>
                <p className="mt-1 text-[13px] text-ink/65">
                  Too many wrong PINs. You can try again when the time is up.
                </p>
              </div>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {saved && !current && (
            <p className="rise flex items-center gap-2 rounded-control bg-success-soft px-3 py-2.5 text-[13px] font-medium text-success" role="status">
              <Icon name="check-circle" size={16} className="shrink-0" />
              New PIN saved. Enter it to finish.
            </p>
          )}
          <div>
            <div className="max-w-xs">
              <DigitField
                label={label}
                hint={hint}
                error={current?.message}
                length={4}
                value={value}
                onChange={(next) => {
                  setSaved(false);
                  onChange(next);
                }}
                masked
                autoFocus={autoFocus}
              />
            </div>
            {!lastTry && (
              <button
                type="button"
                onClick={startReset}
                className="inline-flex min-h-11 items-center gap-1 rounded-control text-[13px] text-ink/65 hover:text-ink"
              >
                Forgot PIN? <span className="font-semibold text-ink underline underline-offset-2">Reset it</span>
              </button>
            )}
          </div>
          {lastTry && <LastTry onReset={startReset} />}
        </div>
      )}
    </div>
  );
}
