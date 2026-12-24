"use client";

import { useEffect, useState } from "react";
import { PinField } from "@/components/auth/PinField";
import { Button } from "@/components/ui/Button";
import { usePendingAction } from "@/hooks/usePendingAction";
import { performClientLogout } from "@/lib/auth/client-logout";
import { resolveAuthDestination } from "@/lib/domains";
import { formatNaira } from "@/lib/money";
import { readPinProblem, type PinProblem } from "@/lib/pin-feedback";

type State = { left: number; blocked: string | null };

const NO_ANSWER = "We could not reach DataGrid. Check your connection and try again.";

/** Closing the account for good: what goes, what stays, what is in the way, then the PIN. */
export function CloseAccount() {
  const [state, setState] = useState<State | null>(null);
  const [pin, setPin] = useState("");
  const [giveUp, setGiveUp] = useState(false);
  const [problem, setProblem] = useState<PinProblem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = usePendingAction<"close">();

  useEffect(() => {
    fetch("/api/account/close")
      .then(async (res) => (res.ok ? setState(await res.json()) : setError(NO_ANSWER)))
      .catch(() => setError(NO_ANSWER));
  }, []);

  function close() {
    void run("close", async () => {
      setError(null);
      const res = await fetch("/api/account/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, giveUp }),
      }).catch(() => null);
      const data = await res?.json().catch(() => ({}));
      if (res?.ok) {
        await performClientLogout("/api/auth/logout", resolveAuthDestination("/login"));
        return;
      }
      const wrongPin = data ? readPinProblem(data) : null;
      setProblem(wrongPin);
      if (!wrongPin) setError(data?.error || NO_ANSWER);
    });
  }

  const agreed = !state?.left || giveUp;
  return (
    <div className="space-y-5">
      <ul className="list-disc space-y-1.5 pl-5 text-sm leading-normal text-ink/72">
        <li>Your name, email, PIN, saved numbers, Auto-pay and saved slips are deleted.</li>
        <li>You cannot sign in again, and nobody can bring the account back.</li>
        <li>Records of payments stay with us for as long as the law asks.</li>
        <li>Do not send money to your DataGrid account number after this.</li>
      </ul>

      {state?.blocked && (
        <p className="rounded-control bg-info-soft px-3 py-2.5 text-[13px] font-medium text-info" role="status">
          {state.blocked}
        </p>
      )}

      {state && !state.blocked && (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (pin.length === 4 && agreed) close();
          }}
        >
          {state.left > 0 && (
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-ink">
              <input
                type="checkbox"
                checked={giveUp}
                onChange={(event) => setGiveUp(event.target.checked)}
                className="h-5 w-5 shrink-0 accent-(--forest)"
              />
              <span>I give up the {formatNaira(state.left)} that is left</span>
            </label>
          )}
          <PinField
            label="Your PIN"
            value={pin}
            onChange={setPin}
            problem={problem}
            onResetDone={() => setProblem(null)}
          />
          <Button type="submit" variant="danger" fullWidth loading={pending} disabled={pin.length !== 4 || !agreed}>
            Close my account
          </Button>
        </form>
      )}

      {error && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
