"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { PinPad } from "@/components/buy/PinPad";
import { LastTry, PinLocked } from "@/components/auth/PinHelp";
import { PinReset } from "@/components/auth/PinReset";
import { Icon } from "@/components/ui/Icon";
import { usePinRefusal } from "@/hooks/usePinRefusal";
import type { PinProblem } from "@/lib/pin-feedback";

/**
 * The PIN step of a payment: the pad, what went wrong with the last PIN, the lock and the
 * reset. It stays in the same place throughout, so the order around it is left as it was.
 */
export function PinEntry({
  value,
  onChange,
  onComplete,
  disabled,
  hint,
  problem,
  onResetDone,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete: (pin: string) => void;
  disabled?: boolean;
  hint: ReactNode;
  /** Why the last PIN was refused. A new object for every refusal. */
  problem: PinProblem | null;
  /** A new PIN was saved: forget the refusal, the order is still waiting. */
  onResetDone: () => void;
}) {
  const [resetting, setResetting] = useState(false);
  const [saved, setSaved] = useState(false);
  /** The refusal whose shake has already been seen. */
  const [seen, setSeen] = useState<PinProblem | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const changeRef = useRef(onChange);
  const { current, seconds, locked, lastTry } = usePinRefusal(problem);

  useEffect(() => {
    changeRef.current = onChange;
  }, [onChange]);

  // The pad leaves before it can empty itself.
  useEffect(() => {
    if (problem?.lockedUntil) changeRef.current("");
  }, [problem]);

  // Not before the payment has ended: the loader gives focus back as it closes, and that
  // scrolls the sheet to whatever had it.
  useEffect(() => {
    if (!problem || resetting || disabled) return;
    const frame = window.requestAnimationFrame(() => rootRef.current?.scrollIntoView({ block: "nearest" }));
    return () => window.cancelAnimationFrame(frame);
  }, [problem, resetting, disabled]);

  function startReset() {
    onChange("");
    setSaved(false);
    setSeen(problem);
    setResetting(true);
  }

  if (resetting) {
    return (
      <div className="mx-auto max-w-sm border-t border-line pt-4">
        <PinReset
          hasPin
          onDone={() => {
            onChange("");
            setSeen(problem);
            setSaved(true);
            setResetting(false);
            onResetDone();
          }}
          onCancel={() => setResetting(false)}
        />
      </div>
    );
  }

  return (
    <div ref={rootRef} className="scroll-my-4">
      {current && locked ? (
        <PinLocked
          seconds={seconds}
          onReset={startReset}
          heading={
            <div role="alert">
              <h3 className="display text-2xl text-ink">Account locked</h3>
              <p className="mt-1 text-[13px] text-ink/65">
                Too many wrong PINs. You can try again when the time is up.
              </p>
            </div>
          }
        />
      ) : (
        <>
          {saved && !current && !disabled ? (
            <p className="rise mb-3 flex items-center justify-center gap-2 rounded-control bg-success-soft px-3 py-2.5 text-[13px] font-semibold text-success" role="status">
              <Icon name="check-circle" size={16} className="shrink-0" />
              New PIN saved. Enter it to finish.
            </p>
          ) : (
            <p className="mb-3 text-center text-[13px] text-ink/72 [@media(max-height:700px)]:mb-1.5 [@media(max-height:700px)]:text-xs" aria-live="polite">
              {hint}
            </p>
          )}
          <PinPad
            value={value}
            onChange={onChange}
            onComplete={(pin) => {
              setSaved(false);
              onComplete(pin);
            }}
            disabled={disabled}
            denied={Boolean(current) && current !== seen}
            onDeniedReset={() => setSeen(current)}
            message={current?.message}
            below={
              lastTry && (
                <div className="mx-auto mt-3 max-w-sm">
                  <LastTry onReset={startReset} />
                </div>
              )
            }
          />
          {!lastTry && (
            <div className="mt-1 text-center [@media(max-height:700px)]:mt-0">
              <button
                type="button"
                disabled={disabled}
                onClick={startReset}
                className="inline-flex min-h-11 items-center gap-1 rounded-control px-3 text-[13px] text-ink/65 hover:bg-well disabled:opacity-50"
              >
                Forgot PIN? <span className="font-bold text-brand">Reset it</span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
