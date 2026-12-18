"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion, type PanInfo } from "framer-motion";
import { cn } from "@/lib/cn";
import { triggerHaptic } from "@/lib/haptics";
import { formatNaira } from "@/lib/money";
import { buildBarcodeWeights } from "@/lib/receipt-export";

export type DeckPassItem = {
  code: string;
  name: string;
  shortName: string;
  inputLabel: string;
  price: number;
};

export type DeckPassVisual = {
  registry: string;
  cardGradient: string;
  accentPill: string;
  stripColor: string;
  dotColor: string;
};

// True ISO/IEC 7810 ID-1 proportions (85.60mm x 53.98mm => 1.586:1)
const PEEK_Y = 36;
const SHUFFLE_SWAP_MS = 195;

function reconcileDeckOrder(
  prev: string[],
  services: DeckPassItem[],
  activeCode: string
): string[] {
  const validCodes = services.map((s) => s.code);
  const filtered = prev.filter((c) => validCodes.includes(c));
  const missing = validCodes.filter((c) => !filtered.includes(c));
  const merged = [...missing, ...filtered];
  if (!activeCode || !validCodes.includes(activeCode)) return merged;
  if (merged[merged.length - 1] === activeCode) return merged;
  return [...merged.filter((c) => c !== activeCode), activeCode];
}

function EmvChipSvg() {
  const gradId = useId();
  return (
    <svg
      width="38"
      height="28"
      viewBox="0 0 38 28"
      fill="none"
      className="shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
      aria-hidden
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="0"
          y1="0"
          x2="38"
          y2="28"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#f7dca0" />
          <stop offset="48%" stopColor="#dca743" />
          <stop offset="100%" stopColor="#b87f22" />
        </linearGradient>
      </defs>
      <rect
        x="0.75"
        y="0.75"
        width="36.5"
        height="26.5"
        rx="5.5"
        fill={`url(#${gradId})`}
        stroke="rgba(255,255,255,0.48)"
        strokeWidth="1"
      />
      <path
        d="M12.5 1V27M25.5 1V27M1 9.5H12.5M25.5 9.5H37M1 18.5H12.5M25.5 18.5H37M12.5 14H25.5"
        stroke="rgba(78,49,9,0.52)"
        strokeWidth="1"
      />
    </svg>
  );
}

function SealMark({ light }: { light?: boolean }) {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <circle
        cx="20"
        cy="20"
        r="17"
        stroke={light ? "rgba(255,255,255,0.28)" : "rgba(11,64,44,0.16)"}
        strokeWidth="1.2"
        strokeDasharray="3 2.2"
      />
      <path
        d="M20 7.5 11 11.5v7c0 5.5 3.8 9.7 9 11.2 5.2-1.5 9-5.7 9-11.2v-7L20 7.5Z"
        fill={light ? "rgba(255,255,255,0.12)" : "rgba(22,134,83,0.08)"}
        stroke={light ? "rgba(242,184,75,0.78)" : "rgba(22,134,83,0.4)"}
        strokeWidth="1.3"
      />
      <path
        d="m16.2 19.6 2.6 2.6 5.2-5.4"
        stroke={light ? "#86efac" : "#168653"}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DeckBarcode({ seed, light }: { seed: string; light?: boolean }) {
  const weights = useMemo(() => buildBarcodeWeights(seed, 28), [seed]);
  return (
    <div className="flex h-5 items-end gap-[1.5px]" aria-hidden>
      {weights.map((w, i) => (
        <span
          key={i}
          className={cn(
            "h-full rounded-[0.5px]",
            light ? "bg-white/85" : "bg-ink/25"
          )}
          style={{ width: `${w * 1.35}px` }}
        />
      ))}
    </div>
  );
}

export function MobileCredentialDeck({
  services,
  activeCode,
  visuals,
  activeIdentifierPreview,
  sandboxMode,
  onSelect,
}: {
  services: DeckPassItem[];
  activeCode: string;
  visuals: Record<string, DeckPassVisual>;
  activeIdentifierPreview: string;
  sandboxMode: boolean;
  onSelect: (code: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const swapTimerRef = useRef<number | null>(null);
  const flipDirRef = useRef<1 | -1>(1);

  // User-shuffled deck order from furthest-back (index 0) to front active card (last index).
  const [deckOrder, setDeckOrder] = useState<string[]>(() => {
    const rest = services
      .filter((s) => s.code !== activeCode)
      .map((s) => s.code);
    return [...rest.reverse(), activeCode];
  });

  const [shuffling, setShuffling] = useState<{
    incoming: string;
    outgoing: string;
    dir: 1 | -1;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (swapTimerRef.current != null) {
        window.clearTimeout(swapTimerRef.current);
      }
    };
  }, []);

  // Derive valid reconciled order without calling setState inside an effect.
  const effectiveOrder = useMemo(
    () => reconcileDeckOrder(deckOrder, services, activeCode),
    [deckOrder, services, activeCode]
  );

  const serviceByCode = useMemo(() => {
    const map = new Map<string, DeckPassItem>();
    for (const s of services) map.set(s.code, s);
    return map;
  }, [services]);

  function triggerShuffleTo(
    targetCode: string,
    opts?: { dir?: 1 | -1; sendOutgoingToBack?: boolean }
  ) {
    const currentFront = effectiveOrder[effectiveOrder.length - 1];
    if (!targetCode || targetCode === currentFront) return;

    triggerHaptic("selection");

    if (swapTimerRef.current != null) {
      window.clearTimeout(swapTimerRef.current);
      swapTimerRef.current = null;
    }

    const commitOrder = () => {
      setDeckOrder((prev) => {
        const reconciled = reconcileDeckOrder(prev, services, activeCode);
        const withoutTarget = reconciled.filter((c) => c !== targetCode);
        if (opts?.sendOutgoingToBack && withoutTarget.length > 1) {
          const outgoing = withoutTarget[withoutTarget.length - 1];
          return [outgoing, ...withoutTarget.slice(0, -1), targetCode];
        }
        return [...withoutTarget, targetCode];
      });
      setShuffling(null);
      onSelect(targetCode);
    };

    if (prefersReduced) {
      commitOrder();
      return;
    }

    const dir: 1 | -1 = opts?.dir ?? flipDirRef.current;
    flipDirRef.current = dir === 1 ? -1 : 1;

    setShuffling({ incoming: targetCode, outgoing: currentFront, dir });
    swapTimerRef.current = window.setTimeout(() => {
      swapTimerRef.current = null;
      commitOrder();
    }, SHUFFLE_SWAP_MS);
  }

  function shuffleNext(dir: 1 | -1 = 1) {
    if (effectiveOrder.length < 2) return;
    // Deal the pass right behind the front card so swiping / shuffling cycles through all cards.
    const nextCode = effectiveOrder[effectiveOrder.length - 2];
    triggerShuffleTo(nextCode, { dir, sendOutgoingToBack: true });
  }

  function handleFrontDragEnd(
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) {
    if (Math.abs(info.offset.x) > 52 || Math.abs(info.velocity.x) > 340) {
      const swipeDir: 1 | -1 = info.offset.x >= 0 ? 1 : -1;
      shuffleNext(swipeDir);
    }
  }

  const orderedCards = effectiveOrder
    .map((code) => serviceByCode.get(code))
    .filter((s): s is DeckPassItem => Boolean(s));

  const cardCount = orderedCards.length;
  const activeIndexDisplay = Math.max(
    1,
    services.findIndex((s) => s.code === activeCode) + 1
  );

  return (
    <section
      aria-label="Identity credential pass deck"
      className="-mx-4 space-y-2.5 overflow-x-clip px-4 pb-2 pt-0.5 sm:-mx-5 sm:px-5"
    >
      {/* Subtle Deck Control Header */}
      <div className="mx-auto flex w-full max-w-[364px] items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <span className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink/52">
            ID Pass Deck · {activeIndexDisplay}/{services.length}
          </span>
          <span className="text-[10.5px] text-ink/42">Tap or swipe</span>
        </div>
        <button
          type="button"
          onClick={() => shuffleNext(flipDirRef.current)}
          className="pressable inline-flex items-center gap-1 rounded-full border border-ink/[0.1] bg-white px-2.5 py-1 text-[11px] font-semibold text-ink/75 shadow-[0_1px_3px_rgba(6,28,20,0.06)] transition hover:border-green/40 hover:text-green"
        >
          <motion.svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            animate={
              shuffling && !prefersReduced
                ? { rotate: shuffling.dir * 180 }
                : { rotate: 0 }
            }
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <path d="M16 3h5v5" />
            <path d="M4 20 21 3" />
            <path d="M21 16v5h-5" />
            <path d="M15 15 21 21" />
            <path d="M4 4l5 5" />
          </motion.svg>
          <span>Shuffle</span>
        </button>
      </div>

      {/* True ISO/IEC 7810 ID-1 (1.586:1 — 85.6mm x 53.98mm) Layered Physical Card Deck */}
      <div className="relative mx-auto w-full max-w-[364px] select-none">
        {/* Exact flow-height spacer: (N - 1) * PEEK_Y + true 1.586:1 ID card height */}
        <div
          className="pointer-events-none w-full aspect-[1.586/1]"
          style={{ marginTop: `${Math.max(0, cardCount - 1) * PEEK_Y}px` }}
          aria-hidden
        />

        {orderedCards.map((pass, stackIdx) => {
          const isFront = stackIdx === cardCount - 1;
          const depthFromFront = cardCount - 1 - stackIdx;
          const visual = visuals[pass.code];
          const baseY = stackIdx * PEEK_Y;
          const baseScale = isFront
            ? 1
            : Math.max(0.915, 1 - depthFromFront * 0.016);

          const isIncoming = shuffling?.incoming === pass.code;
          const isOutgoing = shuffling?.outgoing === pass.code;
          const dir = shuffling?.dir ?? 1;
          const showRadiantFace = isFront || isIncoming;

          // Physical 2-stage card-shuffle choreography:
          // Stage 1 (pull & fan):
          //   - Incoming card pulls sideways from the deck with wrist-flick tilt & slight lift
          //   - Outgoing front card slides & tilts opposite to clear the front slot
          //   - Remaining cards subtly ripple so the whole stack reacts physically
          // Stage 2 (deal & settle):
          //   - Reordered deck springs incoming over the top onto front while outgoing tucks underneath
          let targetX = 0;
          let targetY = baseY;
          let targetRotate = 0;
          let targetScale = baseScale;
          let zIndex = stackIdx + 1;

          if (shuffling) {
            if (isIncoming) {
              targetX = dir * 48;
              targetY = Math.max(0, baseY - 22);
              targetRotate = dir * 5.8;
              targetScale = 1.025;
              zIndex = cardCount + 12;
            } else if (isOutgoing) {
              targetX = -dir * 34;
              targetY = baseY + 12;
              targetRotate = -dir * 3.8;
              targetScale = 0.945;
              zIndex = cardCount + 4;
            } else {
              const rippleDir = stackIdx % 2 === 0 ? -1 : 1;
              targetX = rippleDir * 5;
              targetY = baseY + 3;
              targetRotate = rippleDir * 1.1;
            }
          }

          return (
            <motion.div
              key={pass.code}
              role={isFront ? undefined : "button"}
              tabIndex={isFront ? undefined : 0}
              aria-label={
                isFront
                  ? `${pass.name} active ID pass`
                  : `Shuffle ${pass.name} (${formatNaira(pass.price, { compact: true })}) to front`
              }
              onClick={() => {
                if (!isFront) triggerShuffleTo(pass.code);
              }}
              onKeyDown={(e) => {
                if (!isFront && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  triggerShuffleTo(pass.code);
                }
              }}
              drag={isFront && !prefersReduced ? "x" : false}
              dragDirectionLock
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.44}
              onDragEnd={isFront ? handleFrontDragEnd : undefined}
              whileDrag={isFront ? { rotate: 2.2, scale: 1.018 } : undefined}
              initial={false}
              animate={{
                x: targetX,
                y: targetY,
                rotate: targetRotate,
                scale: targetScale,
              }}
              transition={
                prefersReduced
                  ? { duration: 0.12 }
                  : shuffling
                    ? { duration: 0.19, ease: [0.22, 1, 0.36, 1] }
                    : { type: "spring", stiffness: 320, damping: 25, mass: 0.85 }
              }
              style={{
                zIndex,
                top: 0,
                left: 0,
                right: 0,
                transformOrigin: "center top",
                willChange: "transform",
              }}
              className={cn(
                "absolute w-full aspect-[1.586/1] rounded-[18px] transition-shadow duration-200",
                showRadiantFace
                  ? "shadow-[0_22px_42px_-16px_rgba(4,28,19,0.58),0_6px_14px_-6px_rgba(4,28,19,0.28)]"
                  : "shadow-[0_-3px_14px_-8px_rgba(6,28,20,0.18),0_10px_22px_-14px_rgba(6,28,20,0.24)]",
                isFront
                  ? "touch-pan-y cursor-grab active:cursor-grabbing"
                  : "cursor-pointer"
              )}
            >
              {/* Layer 1: Back Stacked Full ID-1 Card (always mounted for smooth crossfade) */}
              <div
                aria-hidden={showRadiantFace}
                className={cn(
                  "absolute inset-0 flex h-full w-full flex-col justify-between overflow-hidden rounded-[18px] border border-ink/[0.11] bg-gradient-to-b from-white via-[#fcfbf8] to-[#f1efe8] px-4 pb-3.5 pt-2.5 transition-opacity duration-200",
                  showRadiantFace ? "opacity-0" : "opacity-100"
                )}
              >
                {/* Registry accent top hairline */}
                <div
                  className="absolute inset-x-0 top-0 h-[3px]"
                  style={{ backgroundColor: visual?.stripColor || "#168653" }}
                />

                {/* Peeking Top Header Strip */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: visual?.dotColor || "#168653" }}
                    />
                    <span className="truncate text-[13px] font-bold tracking-[-0.015em] text-ink">
                      {pass.shortName}
                    </span>
                    <span className="font-mono-num shrink-0 text-[11.5px] font-semibold text-ink/52">
                      · {formatNaira(pass.price, { compact: true })}
                    </span>
                  </div>
                  <span className="font-mono-num shrink-0 rounded-full border border-ink/[0.08] bg-[#f5f4ef] px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-ink/60">
                    {visual?.registry || "ID"}
                  </span>
                </div>

                {/* Subtle ID Card interior visible as cards fan & shuffle */}
                <div className="flex items-center justify-between opacity-55">
                  <div className="h-6 w-9 rounded-md border border-ink/10 bg-ink/[0.04]" />
                  <SealMark />
                </div>
                <div className="flex items-end justify-between opacity-45">
                  <DeckBarcode seed={pass.code} />
                  <span className="font-mono-num text-[9.5px] font-semibold uppercase tracking-wider text-ink/50">
                    {pass.name}
                  </span>
                </div>
              </div>

              {/* Layer 2: Active / Incoming Full ID-1 Radiant Credential Face */}
              <div
                aria-hidden={!showRadiantFace}
                style={{ background: visual?.cardGradient }}
                className={cn(
                  "absolute inset-0 flex h-full w-full flex-col justify-between overflow-hidden rounded-[18px] border border-white/18 p-4 text-white transition-opacity duration-200",
                  showRadiantFace ? "opacity-100" : "opacity-0"
                )}
              >
                {/* Specular glass top sheen */}
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.08] to-transparent"
                  aria-hidden
                />

                {/* Top Row: Official Registry Header + Price Pill */}
                <div className="relative z-10 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono-num text-[9px] font-semibold uppercase tracking-[0.16em] text-[#f2b84b]">
                      Federal Republic of Nigeria · {visual?.registry || "Registry"}
                    </p>
                    <p className="mt-0.5 truncate text-[14px] font-bold tracking-[-0.015em] text-white">
                      {pass.name}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "font-mono-num shrink-0 rounded-full border border-white/18 bg-white/12 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-xs",
                      visual?.accentPill || "text-[#86efac]"
                    )}
                  >
                    {formatNaira(pass.price, { compact: true })}
                  </span>
                </div>

                {/* Middle Row: Brushed Gold EMV Chip + Live Number + Heraldic Seal */}
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <EmvChipSvg />
                    <div className="min-w-0">
                      <p className="font-mono-num text-[9px] uppercase tracking-[0.14em] text-white/55">
                        {pass.inputLabel}
                      </p>
                      <p className="font-mono-num mt-0.5 truncate text-[15.5px] font-bold tracking-[0.07em] text-white">
                        {isFront ? activeIdentifierPreview : "•••••••••••"}
                      </p>
                    </div>
                  </div>
                  <SealMark light />
                </div>

                {/* Bottom Row: White Micro-Barcode + Output Pill */}
                <div className="relative z-10 flex items-end justify-between gap-3">
                  <DeckBarcode
                    seed={`${pass.code}:${isFront ? activeIdentifierPreview : "CARD"}`}
                    light
                  />
                  <span className="font-mono-num shrink-0 rounded-full border border-white/18 bg-white/10 px-2.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-white/85">
                    {sandboxMode ? "Sandbox · PDF/PNG" : "PDF · PNG Slip"}
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
