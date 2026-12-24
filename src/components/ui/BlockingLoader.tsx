"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/cn";
import { Squares } from "@/components/ui/Squares";

type BlockingOptions = {
  /** Prevent a quick response from flashing the overlay too briefly. */
  minimumMs?: number;
};

type BlockingLoaderContextValue = {
  active: boolean;
  runBlocking: <T>(
    operation: () => Promise<T>,
    options?: BlockingOptions
  ) => Promise<T>;
};

const BlockingLoaderContext = createContext<BlockingLoaderContextValue | null>(null);
/** Long enough not to flash; the customer is never kept waiting for show. */
const LOADER_MINIMUM_MS = 350;

function BlockingOverlay({
  active,
  overlayRef,
}: {
  active: boolean;
  overlayRef: React.RefObject<HTMLDivElement | null>;
}) {
  const reduced = useReducedMotion();

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          ref={overlayRef}
          role="status"
          aria-live="assertive"
          aria-atomic="true"
          aria-label="DataGrid is processing your request"
          data-blocking-loader-overlay
          tabIndex={-1}
          className="fixed inset-0 z-[9999] flex cursor-wait items-center justify-center bg-scrim/35 px-5"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduced ? undefined : { opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.18, ease: "easeOut" }}
        >
          <motion.div
            className="flex flex-col items-center gap-4 rounded-card bg-card px-9 py-7 shadow-lift"
            initial={reduced ? false : { y: 8, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={reduced ? undefined : { y: 4, scale: 0.99 }}
            transition={{ duration: reduced ? 0 : 0.2, ease: "easeOut" }}
          >
            <Squares busy className="text-5xl text-forest" />
            <p aria-hidden className="text-sm font-semibold text-ink">
              Working on it
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function BlockingLoaderProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activeJobs, setActiveJobs] = useState(0);
  const overlayRef = useRef<HTMLDivElement>(null);
  const priorFocus = useRef<HTMLElement | null>(null);
  const active = activeJobs > 0;

  const runBlocking = useCallback(
    async <T,>(
      operation: () => Promise<T>,
      { minimumMs = LOADER_MINIMUM_MS }: BlockingOptions = {}
    ) => {
      const startedAt = performance.now();
      // Transaction handlers use React transitions. Force the blocker into
      // the urgent lane so its visible state cannot be batched with completion.
      flushSync(() => {
        setActiveJobs((count) => count + 1);
      });

      try {
        return await operation();
      } finally {
        const remaining = minimumMs - (performance.now() - startedAt);
        if (remaining > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, remaining));
        }
        flushSync(() => {
          setActiveJobs((count) => Math.max(0, count - 1));
        });
      }
    },
    []
  );

  useEffect(() => {
    if (!active) return;

    priorFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const inertStates = new Map<HTMLElement, boolean>();

    const blockSibling = (node: Node) => {
      if (!(node instanceof HTMLElement)) return;
      if (node.hasAttribute("data-blocking-loader-overlay")) return;
      if (!inertStates.has(node)) inertStates.set(node, node.inert);
      node.inert = true;
    };

    Array.from(document.body.children).forEach(blockSibling);
    const observer = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach(blockSibling));
    });
    observer.observe(document.body, { childList: true });

    root.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => overlayRef.current?.focus());

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      inertStates.forEach((wasInert, element) => {
        if (element.isConnected) element.inert = wasInert;
      });
      root.style.overflow = previousOverflow;
      if (priorFocus.current?.isConnected) priorFocus.current.focus({ preventScroll: true });
    };
  }, [active]);

  return (
    <BlockingLoaderContext.Provider value={{ active, runBlocking }}>
      <div
        aria-busy={active}
        className={cn(
          "flex min-h-full flex-1 flex-col",
          active && "pointer-events-none select-none"
        )}
      >
        {children}
      </div>
      <BlockingOverlay active={active} overlayRef={overlayRef} />
    </BlockingLoaderContext.Provider>
  );
}

export function useBlockingLoader() {
  const context = useContext(BlockingLoaderContext);
  if (!context) {
    throw new Error("useBlockingLoader must be used within BlockingLoaderProvider");
  }
  return context;
}
