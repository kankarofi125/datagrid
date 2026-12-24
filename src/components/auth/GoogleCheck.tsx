import type { CSSProperties } from "react";
import { TURN, type CodePhase } from "@/components/auth/AuthCodeField";
import { Icon } from "@/components/ui/Icon";
import { DONE_MARK } from "@/lib/arrival";
import { cn } from "@/lib/cn";

const { square, gap, radius } = DONE_MARK;
const SIDE = 2 * square + gap;

/**
 * What a code check shows, for a sign-in without a code: the light goes round the mark, then
 * settles with a tick. leaveForApp carries it over to the dashboard from there.
 */
export function GoogleCheck({ phase }: { phase: CodePhase }) {
  const done = phase === "done";
  return (
    <div
      role="status"
      className="fixed inset-0 z-[90] grid place-items-center bg-canvas transition-opacity duration-200 starting:opacity-0"
    >
      <div className="relative" style={{ width: SIDE, height: SIDE }}>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            aria-hidden
            data-done-square={done ? i : undefined}
            className={cn(
              "absolute grid place-items-center",
              done ? (i === 3 ? "bg-brand" : "bg-forest") : "code-light bg-forest"
            )}
            style={
              {
                left: (i % 2) * (square + gap),
                top: Math.floor(i / 2) * (square + gap),
                width: square,
                height: square,
                borderRadius: radius,
                "--turn": TURN[i],
              } as CSSProperties
            }
          >
            {done && i === 3 && (
              <Icon name="check" size={square * 0.6} strokeWidth={3} className="draw-tick text-on-brand" />
            )}
          </span>
        ))}
        <p className="absolute left-1/2 top-full mt-7 w-max -translate-x-1/2 text-[15px] text-ink/72">
          Signing you in with Google
        </p>
      </div>
    </div>
  );
}
