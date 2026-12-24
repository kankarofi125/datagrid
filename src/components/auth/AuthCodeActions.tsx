"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

/** The one main button on a sign-in screen: the ribbon colours, left to right. */
export const AUTH_CTA =
  "bg-linear-to-r from-brand via-[#c21d2b] to-[#641843] transition-[filter,opacity] hover:brightness-110 disabled:text-white disabled:not-aria-busy:opacity-45";

/** On desktop the title is across the page from the PIN boxes, so this says it again beside them. */
export function PinCaption({ children }: { children: ReactNode }) {
  return (
    <p aria-hidden="true" className="hidden text-center text-[15px] font-medium text-ink/75 lg:block">
      {children}
    </p>
  );
}

/** What sits under the code boxes: time left and resend, or one clear button once it has expired. */
export function AuthCodeActions({
  hidden,
  remainingSec,
  counting,
  cooldown,
  sending,
  disabled,
  onResend,
  children,
}: {
  /** Fades out (and leaves the tab order) while the boxes are curled up. */
  hidden: boolean;
  remainingSec: number;
  counting: boolean;
  cooldown: number;
  sending: boolean;
  disabled: boolean;
  onResend: () => void;
  children?: ReactNode;
}) {
  const expired = counting && remainingSec <= 0;
  const left = Math.max(0, remainingSec);
  return (
    <div
      inert={hidden}
      className={cn(
        "flex flex-col items-center gap-1 text-center transition-opacity duration-200",
        hidden && "opacity-0"
      )}
    >
      {expired ? (
        <>
          <p role="status" className="mb-3 text-[13px] font-medium text-danger">
            This code has expired.
          </p>
          <Button
            fullWidth
            size="lg"
            className={AUTH_CTA}
            loading={sending}
            disabled={disabled || cooldown > 0}
            onClick={onResend}
          >
            {sending
              ? "Sending…"
              : cooldown > 0
                ? `Try again in ${cooldown}s`
                : "Send a new code"}
          </Button>
        </>
      ) : (
        <>
          <button
            type="button"
            disabled={disabled || sending || cooldown > 0}
            aria-busy={sending || undefined}
            onClick={onResend}
            className="num inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 text-[13px] font-semibold text-brand transition-colors hover:bg-well disabled:text-ink/65"
          >
            {sending && <Spinner className="h-3.5 w-3.5" />}
            {sending
              ? "Sending…"
              : cooldown > 0
                ? `Resend code in ${cooldown}s`
                : "Resend code"}
          </button>
          {counting && (
            <p className="num text-xs text-ink/65">
              Expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
            </p>
          )}
        </>
      )}
      {children}
    </div>
  );
}
