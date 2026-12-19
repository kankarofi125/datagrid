"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
} from "framer-motion";

/**
 * Slim, luminous water-droplet Liquid Glass indicator for mobile floating button plates.
 *
 * Physics model:
 * 1. Measures its own `inset-[5px]` track (`clientWidth` / `clientHeight`) and insets the
 *    water bead vertically & horizontally (`insetY = 4px`, `insetX = 3px`) so the droplet
 *    is slender, airy, and framed cleanly inside the white liquid-glass dock.
 * 2. Three coupled spring beads (lead, mid, trail) inside an isotropic SVG metaball +
 *    3D specular-lighting filter (`feGaussianBlur` + `feColorMatrix` + `feSpecularLighting`)
 *    rendered in a lighter, clear emerald-jade water gradient so it stretches into a
 *    translucent teardrop on tab switches and rebounds with surface-tension bounce.
 * 3. Imperative GPU-only concentric water-ripple rings + sweeping surface glint on arrival.
 */
const INSET_Y = 4;
const INSET_X = 3;

export function LiquidDockIndicator({
  activeIndex,
  count,
}: {
  activeIndex: number;
  count: number;
}) {
  const prefersReduced = useReducedMotion();
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const filterId = `dg-liquid-water-${rawId}`;
  const gradId = `dg-liquid-grad-${rawId}`;

  const trackRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 354, h: 50 });
  const prevIdxRef = useRef(activeIndex);
  const hasInitializedRef = useRef(false);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver(() => {
      const w = Math.max(160, Math.round(el.clientWidth));
      const h = Math.max(40, Math.round(el.clientHeight));
      setDims((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const slotW = dims.w / count;
  // Slimmer, lighter water bead centered cleanly inside each tab slot
  const pillW = Math.max(44, slotW - INSET_X * 2);
  const pillH = Math.max(36, dims.h - INSET_Y * 2);
  const pillY = (dims.h - pillH) / 2;
  const pillR = pillH / 2;
  const targetLeft = activeIndex * slotW + (slotW - pillW) / 2;

  const targetX = useMotionValue(targetLeft);

  // Three coupled under-damped springs for organic liquid teardrop cohesion & crisp settle
  const leadX = useSpring(
    targetX,
    prefersReduced
      ? { stiffness: 700, damping: 55 }
      : { stiffness: 330, damping: 22, mass: 0.82 }
  );
  const midX = useSpring(
    targetX,
    prefersReduced
      ? { stiffness: 700, damping: 55 }
      : { stiffness: 245, damping: 21, mass: 0.92 }
  );
  const trailX = useSpring(
    targetX,
    prefersReduced
      ? { stiffness: 700, damping: 55 }
      : { stiffness: 175, damping: 20, mass: 1.04 }
  );

  // Live velocity drives incompressible vertical pinch (volume conservation)
  const leadVelocity = useVelocity(leadX);
  const leadScaleY = useTransform(leadVelocity, (v) => {
    if (prefersReduced) return 1;
    const speed = Math.min(Math.abs(v), 1800);
    return 1 - (speed / 1800) * 0.14;
  });

  // Trailing beads taper smoothly as they stretch away from the leading water head
  const separation = useTransform([leadX, trailX], ([l, t]: number[]) =>
    Math.min(Math.abs(l - t), slotW * 1.4)
  );
  const midScaleY = useTransform(separation, [0, slotW * 1.05], [0.92, 0.72]);
  const trailScaleY = useTransform(separation, [0, slotW * 1.15], [0.84, 0.54]);

  // Imperative arrival splash ripples & traveling liquid glint
  const rippleX = useMotionValue(targetLeft);
  const rippleScale = useMotionValue(0.62);
  const rippleOpacity = useMotionValue(0);

  const ripple2Scale = useMotionValue(0.68);
  const ripple2Opacity = useMotionValue(0);

  const glintOffsetX = useMotionValue(-100);
  const glintOpacity = useMotionValue(0);

  // Incompressible liquid jelly bounce on impact
  const plumpScaleY = useMotionValue(1);
  const plumpScaleX = useMotionValue(1);
  const combinedLeadScaleY = useTransform(
    [leadScaleY, plumpScaleY],
    ([vScale, pScale]: number[]) => vScale * pScale
  );

  useEffect(() => {
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      targetX.jump(targetLeft);
      leadX.jump(targetLeft);
      midX.jump(targetLeft);
      trailX.jump(targetLeft);
      rippleX.jump(targetLeft);
      prevIdxRef.current = activeIndex;
      return;
    }

    targetX.set(targetLeft);

    if (prevIdxRef.current !== activeIndex) {
      const dist = Math.abs(activeIndex - prevIdxRef.current);
      const dir: 1 | -1 = activeIndex >= prevIdxRef.current ? 1 : -1;
      prevIdxRef.current = activeIndex;

      if (prefersReduced) return;

      rippleX.jump(targetLeft);
      rippleScale.jump(0.62);
      rippleOpacity.jump(0.45);
      const a1 = animate(rippleScale, 1.16, {
        duration: 0.52,
        ease: [0.16, 1, 0.3, 1],
      });
      const a2 = animate(rippleOpacity, 0, {
        duration: 0.52,
        ease: "easeOut",
      });

      ripple2Scale.jump(0.68);
      ripple2Opacity.jump(0.3);
      const a3 = animate(ripple2Scale, 1.26, {
        duration: 0.65,
        delay: 0.08,
        ease: [0.16, 1, 0.3, 1],
      });
      const a4 = animate(ripple2Opacity, 0, {
        duration: 0.65,
        delay: 0.08,
        ease: "easeOut",
      });

      glintOffsetX.jump(dir > 0 ? -pillW * 0.95 : pillW * 0.95);
      glintOpacity.jump(0.7);
      const a5 = animate(
        glintOffsetX,
        dir > 0 ? pillW * 1.25 : -pillW * 1.25,
        { duration: 0.46, ease: [0.22, 1, 0.36, 1] }
      );
      const a6 = animate(glintOpacity, 0, {
        duration: 0.46,
        ease: "easeOut",
      });

      const wobble = Math.min(0.095, 0.048 + dist * 0.013);
      const a7 = animate(
        plumpScaleX,
        [1, 1 + wobble * 1.15, 1 - wobble * 0.85, 1 + wobble * 0.3, 1],
        { duration: 0.48, times: [0, 0.28, 0.58, 0.8, 1], ease: "easeInOut" }
      );
      const a8 = animate(
        plumpScaleY,
        [1, 1 - wobble * 0.85, 1 + wobble * 0.88, 1 - wobble * 0.26, 1],
        { duration: 0.48, times: [0, 0.28, 0.58, 0.8, 1], ease: "easeInOut" }
      );

      return () => {
        a1.stop();
        a2.stop();
        a3.stop();
        a4.stop();
        a5.stop();
        a6.stop();
        a7.stop();
        a8.stop();
      };
    }
  }, [
    activeIndex,
    targetLeft,
    pillW,
    targetX,
    leadX,
    midX,
    trailX,
    rippleX,
    rippleScale,
    rippleOpacity,
    ripple2Scale,
    ripple2Opacity,
    glintOffsetX,
    glintOpacity,
    plumpScaleX,
    plumpScaleY,
    prefersReduced,
  ]);

  return (
    <div
      ref={trackRef}
      aria-hidden
      className="pointer-events-none absolute inset-[5px] z-0 overflow-visible"
    >
      {/* Layer 1: Light Concentric Water-Splash Ripples on Destination Slot */}
      {!prefersReduced && (
        <>
          <motion.span
            style={{
              x: rippleX,
              scale: rippleScale,
              opacity: rippleOpacity,
              top: `${pillY}px`,
              width: `${pillW}px`,
              height: `${pillH}px`,
              willChange: "transform, opacity",
            }}
            className="pointer-events-none absolute left-0 rounded-full border border-[#22a06b]/45 bg-[#22a06b]/[0.09]"
          />
          <motion.span
            style={{
              x: rippleX,
              scale: ripple2Scale,
              opacity: ripple2Opacity,
              top: `${pillY}px`,
              width: `${pillW}px`,
              height: `${pillH}px`,
              willChange: "transform, opacity",
            }}
            className="pointer-events-none absolute left-0 rounded-full border border-[#6ee7b7]/45"
          />
        </>
      )}

      {/* Layer 2: Slim, Luminous 3D Specular-Lit SVG Liquid Metaball Water Droplet */}
      <svg
        width={dims.w}
        height={dims.h}
        viewBox={`0 0 ${dims.w} ${dims.h}`}
        className="pointer-events-none absolute inset-0 overflow-visible"
        style={{
          filter: "drop-shadow(0 4px 10px rgba(22, 134, 83, 0.28))",
        }}
      >
        <defs>
          {/* Lighter, clearer emerald-jade liquid gradient (5.5:1+ white text contrast) */}
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#26ad74" stopOpacity="0.92" />
            <stop offset="52%" stopColor="#178756" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#106b43" stopOpacity="0.95" />
          </linearGradient>

          {!prefersReduced && (
            <filter
              id={filterId}
              x="-24"
              y="-24"
              width={dims.w + 48}
              height={dims.h + 48}
              filterUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              {/* Crisp slim metaball threshold (-10.4 prevents outward bloat) */}
              <feGaussianBlur
                in="SourceGraphic"
                stdDeviation="4.6"
                result="blur"
              />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10.4"
                result="goo"
              />
              {/* Soft overhead liquid glass specular reflection */}
              <feGaussianBlur in="goo" stdDeviation="2.2" result="gooSmooth" />
              <feSpecularLighting
                in="gooSmooth"
                surfaceScale="2.1"
                specularConstant="0.48"
                specularExponent="24"
                lightingColor="#ebfff6"
                result="spec"
              >
                <fePointLight x={dims.w / 2} y={-80} z={145} />
              </feSpecularLighting>
              <feComposite
                in="spec"
                in2="goo"
                operator="in"
                result="specClipped"
              />
              <feMerge>
                <feMergeNode in="goo" />
                <feMergeNode in="specClipped" />
              </feMerge>
            </filter>
          )}
        </defs>

        <g filter={prefersReduced ? undefined : `url(#${filterId})`}>
          {!prefersReduced && (
            <motion.rect
              x={trailX}
              y={pillY}
              width={pillW}
              height={pillH}
              rx={pillR}
              ry={pillR}
              fill={`url(#${gradId})`}
              style={{
                scaleY: trailScaleY,
                scaleX: 0.84,
                transformOrigin: "center center",
                transformBox: "fill-box",
              }}
            />
          )}

          {!prefersReduced && (
            <motion.rect
              x={midX}
              y={pillY}
              width={pillW}
              height={pillH}
              rx={pillR}
              ry={pillR}
              fill={`url(#${gradId})`}
              style={{
                scaleY: midScaleY,
                scaleX: 0.92,
                transformOrigin: "center center",
                transformBox: "fill-box",
              }}
            />
          )}

          <motion.rect
            x={leadX}
            y={pillY}
            width={pillW}
            height={pillH}
            rx={pillR}
            ry={pillR}
            fill={`url(#${gradId})`}
            style={{
              scaleX: prefersReduced ? 1 : plumpScaleX,
              scaleY: prefersReduced ? 1 : combinedLeadScaleY,
              transformOrigin: "center center",
              transformBox: "fill-box",
            }}
          />
        </g>
      </svg>

      {/* Layer 3: Airy Mint Caustic Underglow & Traveling Surface Glint */}
      <motion.div
        style={{
          x: leadX,
          top: `${pillY}px`,
          width: `${pillW}px`,
          height: `${pillH}px`,
          scaleX: prefersReduced ? 1 : plumpScaleX,
          scaleY: prefersReduced ? 1 : combinedLeadScaleY,
          willChange: "transform",
        }}
        className="pointer-events-none absolute left-0 overflow-hidden rounded-full"
      >
        <span
          className="pointer-events-none absolute inset-x-2 bottom-0 h-[38%] rounded-full"
          style={{
            background:
              "radial-gradient(ellipse at 50% 110%, rgba(167, 243, 208, 0.34) 0%, rgba(167, 243, 208, 0.06) 56%, transparent 80%)",
          }}
        />

        {!prefersReduced && (
          <motion.span
            style={{
              x: glintOffsetX,
              opacity: glintOpacity,
              willChange: "transform, opacity",
            }}
            className="pointer-events-none absolute inset-y-0 left-0 w-[62%] -skew-x-12 bg-gradient-to-r from-transparent via-white/36 to-transparent"
          />
        )}
      </motion.div>
    </div>
  );
}
