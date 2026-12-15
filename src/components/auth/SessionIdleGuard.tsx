"use client";

import { useCallback, useEffect, useRef } from "react";
import { clearClientCaches } from "@/lib/client-cache";
import { resolveAuthDestination } from "@/lib/domains";

/** Must match server SESSION_IDLE_MS (10 minutes). */
const IDLE_MS = 10 * 60 * 1000;
const CHECK_EVERY_MS = 15_000;

/**
 * Client-side idle logout: if no pointer/keyboard/touch activity for 10 minutes
 * (including across backgrounded tabs), destroy the session and send the user to login.
 * Complements server-side lastActivityAt checks on navigations/API calls.
 */
export function SessionIdleGuard({
  loginPath,
  expireEndpoint = "/api/auth/session/expire",
}: {
  /** Where to send the user after idle logout */
  loginPath?: string;
  /** Session expiry endpoint (customer vs isolated admin) */
  expireEndpoint?: string;
}) {
  const lastActive = useRef<number>(0);
  const loggingOut = useRef(false);

  const markActive = useCallback(() => {
    lastActive.current = Date.now();
  }, []);

  const logoutIdle = useCallback(async () => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    try {
      await fetch(expireEndpoint, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      /* proceed to login redirect regardless */
    }
    await clearClientCaches();
    const target = loginPath || resolveAuthDestination("/login?session=expired");
    window.location.assign(target);
  }, [expireEndpoint, loginPath]);

  useEffect(() => {
    lastActive.current = Date.now();

    const windowEvents = [
      "pointerdown",
      "keydown",
      "scroll",
      "touchstart",
      "mousemove",
    ] as const;

    const onActivity = () => {
      if (document.visibilityState === "hidden") return;
      if (lastActive.current > 0 && Date.now() - lastActive.current >= IDLE_MS) {
        void logoutIdle();
        return;
      }
      markActive();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      // Check elapsed idle time BEFORE touching lastActive so long background tabs expire immediately.
      if (lastActive.current > 0 && Date.now() - lastActive.current >= IDLE_MS) {
        void logoutIdle();
        return;
      }
      markActive();
    };

    for (const ev of windowEvents) {
      window.addEventListener(ev, onActivity, { passive: true });
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    const id = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (lastActive.current > 0 && Date.now() - lastActive.current >= IDLE_MS) {
        void logoutIdle();
      }
    }, CHECK_EVERY_MS);

    return () => {
      for (const ev of windowEvents) {
        window.removeEventListener(ev, onActivity);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.clearInterval(id);
    };
  }, [logoutIdle, markActive]);

  return null;
}
