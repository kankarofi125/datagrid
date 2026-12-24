"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { GoogleCheck } from "@/components/auth/GoogleCheck";
import { leaveForApp, warmUpApp } from "@/components/auth/leaveForApp";
import { useCodeCheck } from "@/components/auth/useCodeCheck";
import { Icon } from "@/components/ui/Icon";
import { APP_HOME } from "@/lib/after-login";
import { classifyHost } from "@/lib/domains";
import { closeTouchKeyboard } from "@/lib/touch-keyboard";

type Props = {
  /** Web OAuth client ID (public). */
  clientId: string;
  /**
   * GIS context: "signin" | "signup" | "use".
   * Marketing pages use "signin" (Google still offers continue).
   */
  context?: "signin" | "signup" | "use";
  /** Auto-prompt One Tap after load (default true). */
  autoPrompt?: boolean;
};

type GisCredentialResponse = {
  credential?: string;
  select_by?: string;
};

type GoogleAccountsId = {
  initialize: (config: Record<string, unknown>) => void;
  prompt: () => void;
  cancel: () => void;
};

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

const GSI_SRC = "https://accounts.google.com/gsi/client";

function loadGsiScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();

  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${GSI_SRC}"]`
  );
  if (existing) {
    return new Promise((resolve, reject) => {
      if (window.google?.accounts?.id) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("GSI script failed")),
        { once: true }
      );
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("GSI script failed"));
    document.head.appendChild(script);
  });
}

/**
 * Google One Tap — soft top-right prompt (GIS).
 * Does not replace the full OAuth button; works alongside it.
 */
export function GoogleOneTap({
  clientId,
  context = "signin",
  autoPrompt = true,
}: Props) {
  const { phase, check, confirm, reset } = useCodeCheck();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const running = useRef(false);

  const onCredential = useEffectEvent(async ({ credential }: GisCredentialResponse) => {
    if (!credential || running.current) return;
    running.current = true;
    setError(null);
    void closeTouchKeyboard();
    warmUpApp();
    const res = await check(() =>
      fetch("/api/auth/google/one-tap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
        credentials: "same-origin",
      })
    );
    const data = await res?.json().catch(() => ({}));
    if (!res?.ok) {
      setError(
        res
          ? data.error || "Google sign-in failed"
          : "Network error. Try Continue with Google instead."
      );
      reset();
      running.current = false;
      return;
    }
    const next = typeof data.redirectTo === "string" ? data.redirectTo : APP_HOME;
    if (next.startsWith("/login") || next.startsWith("/signup")) {
      // A code, a PIN or the sign-up form comes first. The mark stays until that page shows.
      window.location.replace(next);
      return;
    }
    await confirm({ leaving: true });
    leaveForApp();
  });

  useEffect(() => {
    if (!clientId || !autoPrompt || started.current) return;
    if (typeof window === "undefined") return;
    if (
      classifyHost(window.location.host) === "admin" ||
      window.location.pathname.startsWith("/auth/admin")
    ) {
      return;
    }
    // Low-data mode: Google's script is not worth its size there.
    if (document.documentElement.classList.contains("low-data")) return;

    let cancelled = false;
    started.current = true;

    void (async () => {
      try {
        await loadGsiScript();
        if (cancelled || !window.google?.accounts?.id) return;

        // Origin must be listed under Google Cloud → Web client →
        // Authorized JavaScript origins (scheme + host [+ port], no path).
        // Full OAuth redirect only checks redirect URIs — that is why the
        // button can work while One Tap returns origin_mismatch.
        if (process.env.NODE_ENV !== "production") {
          console.info(
            "[Google One Tap] page origin must be in Authorized JavaScript origins:",
            window.location.origin
          );
        }

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response: GisCredentialResponse) => onCredential(response),
          context,
          auto_select: false,
          cancel_on_tap_outside: true,
          itp_support: true,
          use_fedcm_for_prompt: true,
        });

        // Shown on every visit. After somebody closes it, the browser or Google keeps it away
        // for a while. No rule of our own: Google reports a finished sign-in as "dismissed" too.
        window.google.accounts.id.prompt();
      } catch {
        // Without Google's script the button on the page still works.
      }
    })();

    return () => {
      cancelled = true;
      try {
        window.google?.accounts?.id?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, [autoPrompt, clientId, context]);

  if (phase !== "idle") return <GoogleCheck phase={phase} />;
  if (!error) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed right-3 top-3 z-[90] max-w-[min(92vw,320px)] sm:right-5 sm:top-4"
    >
      <div className="pointer-events-auto flex items-start gap-2 rounded-control border border-danger/25 bg-card px-3.5 py-2.5 text-xs text-danger shadow-lift">
        <Icon name="alert" size={15} />
        {error}
      </div>
    </div>
  );
}

/**
 * Server-friendly host: only renders when a client ID is available.
 * Pass clientId from a Server Component.
 */
export function GoogleOneTapHost({
  clientId,
  context = "signin",
}: {
  clientId?: string | null;
  context?: "signin" | "signup" | "use";
}) {
  if (!clientId) return null;
  return <GoogleOneTap clientId={clientId} context={context} autoPrompt />;
}
