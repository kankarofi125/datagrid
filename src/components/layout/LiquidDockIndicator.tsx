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
 * Water-droplet Liquid Glass indicator for mobile floating button plates.
 *
 * Physics model:
 * 1. Measures its own `inset-[5px]` track (`clientWidth` / `clientHeight`) so
 *    every slot aligns to the exact sub-pixel with the parent 5-column grid.
 * 2. Three coupled spring beads (lead, mid, trail) inside an isotropic SVG
 *    metaball + 3D specular-lighting filter (`feGaussianBlur` + `feColorMatrix` +
 *    `feSpecularLighting`) so the droplet organically elongates into a teardrop,
 *    necks with real surface tension across hops, reflects overhead light smoothly
 *    along its live morphing liquid contour, and settles with an incompressible bounce.
 * 3. Imperative GPU-only dual concentric water-ripple rings + sweeping surface glint
 *    on arrival — zero React re-renders during flight, 100% interruptible on rapid taps.
 */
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
  // Default matches standard 390px viewport (`366px - 12px = 354px`, `62px - 12px = 50px`)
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
  const pillH = dims.h;
  const pillR = pillH / 2;
  const targetLeft = activeIndex * slotW;

  // Source pixel target for isotropic SVG coordinates
  const targetX = useMotionValue(targetLeft);

  // Three coupled under-damped springs for organic liquid teardrop cohesion & brisk slosh settle
  const leadX = useSpring(
    targetX,
    prefersReduced
      ? { stiffness: 700, damping: 55 }
      : { stiffness: 325, damping: 22, mass: 0.84 }
  );
  const midX = useSpring(
    targetX,
    prefersReduced
      ? { stiffness: 700, damping: 55 }
      : { stiffness: 245, damping: 21, mass: 0.94 }
  );
  const trailX = useSpring(
    targetX,
    prefersReduced
      ? { stiffness: 700, damping: 55 }
      : { stiffness: 175, damping: 20, mass: 1.06 }
  );

  // Live velocity drives incompressible vertical pinch (volume conservation)
  const leadVelocity = useVelocity(leadX);
  const leadScaleY = useTransform(leadVelocity, (v) => {
    if (prefersReduced) return 1;
    const speed = Math.min(Math.abs(v), 1800);
    return 1 - (speed / 1800) * 0.13;
  });

  // Trailing beads taper smoothly as they stretch away from the leading water head
  const separation = useTransform([leadX, trailX], ([l, t]: number[]) =>
    Math.min(Math.abs(l - t), slotW * 1.4)
  );
  const midScaleY = useTransform(separation, [0, slotW * 1.05], [0.94, 0.74]);
  const trailScaleY = useTransform(separation, [0, slotW * 1.15], [0.86, 0.56]);

  // Imperative arrival splash ripples & traveling liquid glint (zero React re-renders)
  const rippleX = useMotionValue(targetLeft);
  const rippleScale = useMotionValue(0.58);
  const rippleOpacity = useMotionValue(0);

  const ripple2Scale = useMotionValue(0.64);
  const ripple2Opacity = useMotionValue(0);

  const glintOffsetX = useMotionValue(-120);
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

      // Primary + secondary concentric water ripples in the destination slot
      rippleX.jump(targetLeft);
      rippleScale.jump(0.56);
      rippleOpacity.jump(0.52);
      const a1 = animate(rippleScale, 1.16, {
        duration: 0.54,
        ease: [0.16, 1, 0.3, 1],
      });
      const a2 = animate(rippleOpacity, 0, {
        duration: 0.54,
        ease: "easeOut",
      });

      ripple2Scale.jump(0.64);
      ripple2Opacity.jump(0.35);
      const a3 = animate(ripple2Scale, 1.26, {
        duration: 0.68,
        delay: 0.08,
        ease: [0.16, 1, 0.3, 1],
      });
      const a4 = animate(ripple2Opacity, 0, {
        duration: 0.68,
        delay: 0.08,
        ease: "easeOut",
      });

      // Specular caustic light sheen sweeping across the droplet surface
      glintOffsetX.jump(dir > 0 ? -slotW * 0.95 : slotW * 0.95);
      glintOpacity.jump(0.72);
      const a5 = animate(
        glintOffsetX,
        dir > 0 ? slotW * 1.25 : -slotW * 1.25,
        { duration: 0.48, ease: [0.22, 1, 0.36, 1] }
      );
      const a6 = animate(glintOpacity, 0, {
        duration: 0.48,
        ease: "easeOut",
      });

      // Incompressible liquid wobble on impact (scales with jump distance)
      const wobble = Math.min(0.1, 0.05 + dist * 0.014);
      const a7 = animate(
        plumpScaleX,
        [1, 1 + wobble * 1.15, 1 - wobble * 0.85, 1 + wobble * 0.32, 1],
        { duration: 0.5, times: [0, 0.28, 0.58, 0.8, 1], ease: "easeInOut" }
      );
      const a8 = animate(
        plumpScaleY,
        [1, 1 - wobble * 0.85, 1 + wobble * 0.9, 1 - wobble * 0.28, 1],
        { duration: 0.5, times: [0, 0.28, 0.58, 0.8, 1], ease: "easeInOut" }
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
    slotW,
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
      {/* Layer 1: Dual Concentric Water-Splash Ripples on Destination Slot */}
      {!prefersReduced && (
        <>
          <motion.span
            style={{
              x: rippleX,
              scale: rippleScale,
              opacity: rippleOpacity,
              width: `${slotW}px`,
              height: `${pillH}px`,
              willChange: "transform, opacity",
            }}
            className="pointer-events-none absolute left-0 top-0 rounded-full border-[1.5px] border-[#168653]/52 bg-[#168653]/[0.1]"
          />
          <motion.span
            style={{
              x: rippleX,
              scale: ripple2Scale,
              opacity: ripple2Opacity,
              width: `${slotW}px`,
              height: `${pillH}px`,
              willChange: "transform, opacity",
            }}
            className="pointer-events-none absolute left-0 top-0 rounded-full border border-[#34d399]/48"
          />
        </>
      )}

      {/* Layer 2: Organic 3D Specular-Lit SVG Liquid Metaball Water Droplet */}
      <svg
        width={dims.w}
        height={pillH}
        viewBox={`0 0 ${dims.w} ${pillH}`}
        className="pointer-events-none absolute inset-0 overflow-visible"
        style={{
          filter: "drop-shadow(0 6px 13px rgba(6, 36, 25, 0.4))",
        }}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#166849" />
            <stop offset="50%" stopColor="#0d4631" />
            <stop offset="100%" stopColor="#06271b" />
          </linearGradient>

          {!prefersReduced && (
            <filter
              id={filterId}
              x="-28"
              y="-28"
              width={dims.w + 56}
              height={pillH + 56}
              filterUnits="userSpaceOnUse"
              colorInterpolationFilters="sRGB"
            >
              {/* Fuse the three spring-coupled droplets into one cohesive liquid contour */}
              <feGaussianBlur
                in="SourceGraphic"
                stdDeviation="5.5"
                result="blur"
              />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9.5"
                result="goo"
              />
              {/* Single seamless 3D liquid meniscus specular highlight curving along the water body */}
              <feGaussianBlur in="goo" stdDeviation="2.6" result="gooSmooth" />
              <feSpecularLighting
                in="gooSmooth"
                surfaceScale="2.4"
                specularConstant="0.46"
                specularExponent="22"
                lightingColor="#d4ffec"
                result="spec"
              >
                <fePointLight x={dims.w / 2} y={-82} z={145} />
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
          {/* Trailing meniscus droplet — lags behind and tapers into a cohesive water wake */}
          {!prefersReduced && (
            <motion.rect
              x={trailX}
              y={0}
              width={slotW}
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

          {/* Mid fluid bridge — keeps the water stream plump across multi-tab hops */}
          {!prefersReduced && (
            <motion.rect
              x={midX}
              y={0}
              width={slotW}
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

          {/* Leading primary liquid droplet with velocity pinch + impact jelly wobble */}
          <motion.rect
            x={leadX}
            y={0}
            width={slotW}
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

      {/* Layer 3: Subtle Bottom Mint Caustic Underglow & Traveling Surface Glint */}
      <motion.div
        style={{
          x: leadX,
          width: `${slotW}px`,
          height: `${pillH}px`,
          scaleX: prefersReduced ? 1 : plumpScaleX,
          scaleY: prefersReduced ? 1 : combinedLeadScaleY,
          willChange: "transform",
        }}
        className="pointer-events-none absolute left-0 top-0 overflow-hidden rounded-full"
      >
        <span
          className="pointer-events-none absolute inset-x-2 bottom-0 h-[40%] rounded-full"
          style={{
            background:
              "radial-gradient(ellipse at 50% 110%, rgba(134, 239, 172, 0.3) 0%, rgba(134, 239, 172, 0.05) 56%, transparent 80%)",
          }}
        />

        {!prefersReduced && (
          <motion.span
            style={{
              x: glintOffsetX,
              opacity: glintOpacity,
              willChange: "transform, opacity",
            }}
            className="pointer-events-none absolute inset-y-0 left-0 w-[62%] -skew-x-12 bg-gradient-to-r from-transparent via-white/32 to-transparent"
          />
        )}
      </motion.div>
    </div>
  );
}
