"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  CODE_CHECK_MIN_MS,
  CODE_DONE_MS,
  type CodePhase,
} from "@/components/auth/AuthCodeField";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const OFFLINE_ERROR =
  "We could not reach DataGrid. Check your connection and try again.";

/** Drives AuthCodeField through a code or PIN check, and the page title with it. */
export function useCodeCheck() {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<CodePhase>("idle");
  /** The last code was refused; stays true until the customer types again. */
  const [rejected, setRejected] = useState(false);
  const gathered = useRef(false);

  /** Sends the request while the boxes gather. Null means it never got through. */
  async function check(request: () => Promise<Response>): Promise<Response | null> {
    // A second request in the same check (sign-up without an email step) has nothing to wait for.
    const minimum = reduced || gathered.current ? 0 : CODE_CHECK_MIN_MS;
    gathered.current = true;
    setRejected(false);
    setPhase("checking");
    try {
      const [res] = await Promise.all([request(), wait(minimum)]);
      return res;
    } catch {
      return null;
    }
  }

  function reject() {
    gathered.current = false;
    setRejected(true);
    setPhase("wrong");
  }

  /**
   * Shows the tick; resolves when it has been drawn. With `leaving` it resolves
   * a little early: the last of it plays while the next page is on its way.
   */
  async function confirm({ leaving = false }: { leaving?: boolean } = {}) {
    gathered.current = false;
    setPhase("done");
    await wait(reduced ? 0 : leaving ? CODE_DONE_MS * 0.8 : CODE_DONE_MS);
  }

  function reset() {
    gathered.current = false;
    setRejected(false);
    setPhase("idle");
  }

  return {
    phase,
    rejected,
    /** Boxes are gathered or finished: hide what sits under them. */
    away: phase === "checking" || phase === "done",
    check,
    reject,
    confirm,
    reset,
    settle: () => setPhase("idle"),
    typed: () => setRejected(false),
  };
}

/** Title and description for a code step, following the phase. */
export function codeStepCopy(
  { phase, rejected }: { phase: CodePhase; rejected: boolean },
  opts: {
    title: string;
    description: ReactNode;
    checking: string;
    done: string;
    doneBody?: string;
    /** The title after a refusal. */
    retry?: string;
    /** Leave out where the page shows the error beside the boxes. */
    error?: string | null;
  }
): { title: string; description: ReactNode } {
  if (phase === "checking") return { title: opts.checking, description: null };
  if (phase === "done") return { title: opts.done, description: opts.doneBody ?? null };
  if (rejected && opts.error) {
    return {
      title: opts.retry ?? "Let’s try again",
      description: (
        <span role="alert" className="font-medium text-danger">
          {opts.error}
        </span>
      ),
    };
  }
  return { title: opts.title, description: opts.description };
}
