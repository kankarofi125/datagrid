"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { isNoticeClear, onNoticeChange } from "@/lib/cookie-notice";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISSED_KEY = "dg_install_dismissed";
const INSTALLED_KEY = "dg_install_installed";
const VISITS_KEY = "dg_visits";
const VISIT_RECORDED_KEY = "dg_visit_recorded";
const SHOWN_THIS_SESSION_KEY = "dg_install_prompt_shown";

function readStorage(storage: Storage, key: string) {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(storage: Storage, key: string, value: string) {
  try {
    storage.setItem(key, value);
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
}

function isInstalled() {
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    navigatorWithStandalone.standalone === true ||
    readStorage(localStorage, INSTALLED_KEY) === "1"
  );
}

/**
 * Offer installation after the second browsing session. A dismissal is durable
 * across routes and reloads, while the prompt can appear at most once per session.
 * It waits for the cookie notice, so the two are never on screen together.
 */
export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);
  // Whether the notice shows depends on the page, so look again on each one.
  usePathname();
  const noticeClear = useSyncExternalStore(onNoticeChange, isNoticeClear, () => false);
  const visible = show && noticeClear;

  // Counted as shown only once it can be seen.
  useEffect(() => {
    if (visible) writeStorage(sessionStorage, SHOWN_THIS_SESSION_KEY, "1");
  }, [visible]);

  useEffect(() => {
    let visits = Number(readStorage(localStorage, VISITS_KEY) || "0");
    if (readStorage(sessionStorage, VISIT_RECORDED_KEY) !== "1") {
      visits += 1;
      writeStorage(localStorage, VISITS_KEY, String(visits));
      writeStorage(sessionStorage, VISIT_RECORDED_KEY, "1");
    }

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    let frame = 0;

    const shouldOfferInstall = () =>
      visits >= 2 &&
      !isInstalled() &&
      readStorage(localStorage, DISMISSED_KEY) !== "1" &&
      readStorage(sessionStorage, SHOWN_THIS_SESSION_KEY) !== "1";

    const reveal = () => {
      if (!shouldOfferInstall()) return;
      setShow(true);
    };

    const onBeforeInstallPrompt = (event: Event) => {
      // Keep control of the browser prompt even after the custom prompt has
      // been dismissed, so Chromium does not replace it with its own UI.
      event.preventDefault();
      if (!shouldOfferInstall()) return;
      setDeferred(event as BeforeInstallPromptEvent);
      reveal();
    };

    const onAppInstalled = () => {
      writeStorage(localStorage, INSTALLED_KEY, "1");
      setDeferred(null);
      setShow(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    // iOS does not fire beforeinstallprompt, so show a soft install hint there only.
    if (isIos && shouldOfferInstall()) {
      frame = requestAnimationFrame(reveal);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
      cancelAnimationFrame(frame);
    };
  }, []);

  if (!visible) return null;

  function dismiss() {
    writeStorage(localStorage, DISMISSED_KEY, "1");
    writeStorage(sessionStorage, SHOWN_THIS_SESSION_KEY, "1");
    setDeferred(null);
    setShow(false);
  }

  async function install() {
    if (!deferred) return;

    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") {
      writeStorage(localStorage, INSTALLED_KEY, "1");
    } else {
      writeStorage(localStorage, DISMISSED_KEY, "1");
    }
    setDeferred(null);
    setShow(false);
  }

  return (
    <div
      className="surface rise fixed inset-x-3 bottom-[calc(var(--tabbar-h)+2rem+env(safe-area-inset-bottom))] z-50 p-4 shadow-lift lg:bottom-6 lg:left-auto lg:right-8 lg:w-[340px]"
      role="dialog"
      aria-label="Install DataGrid"
    >
      <div className="flex items-start gap-3">
        <BrandLogo alt="" className="w-10" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">Install DataGrid</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink/65">
            {deferred
              ? "Open it straight from your home screen."
              : "In your browser, tap Share, then Add to Home Screen."}
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="pressable -mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink/72 hover:bg-well hover:text-ink"
          aria-label="Dismiss install prompt"
        >
          <Icon name="x" size={18} />
        </button>
      </div>
      <div className="mt-3 flex gap-2">
        {deferred && (
          <Button size="md" className="flex-1" onClick={install}>
            Install
          </Button>
        )}
        <Button size="md" variant="soft" className="flex-1" onClick={dismiss}>
          {deferred ? "Not now" : "Got it"}
        </Button>
      </div>
    </div>
  );
}
