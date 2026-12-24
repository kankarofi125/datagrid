"use client";

import {
  cubicBezier,
  motion,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { memo, useId, type CSSProperties, type ReactNode } from "react";
import { AuthWaves } from "@/components/auth/AuthWaves";
import { BrandLogo } from "@/components/brand/BrandLogo";

/**
 * The header art folding into an envelope. Everything is driven by one value:
 * 0 is the flat art, 1 is the small envelope at rest.
 */

/** Flat art to resting envelope, in seconds. */
export const FOLD_SECONDS = 1.48;

/** A stretch of the fold, given in seconds, as a range of the 0 to 1 value. */
const during = (from: number, to: number) => [from / FOLD_SECONDS, to / FOLD_SECONDS];

const SIDES = during(0, 0.46);
const BOTTOM = during(0.2, 0.64);
const TOP = during(0.4, 0.86);
const MARK = during(0, 0.74);
const SHADOW = during(0.72, 1.1);
const GLIDE = during(0.93, 1.48);
/** The last flap has landed. */
const SHUT = TOP[1];

export type FoldRect = { x: number; y: number; w: number; h: number };
export type FoldGeometry = {
  /** All three are measured from the shell's top left corner. */
  art: FoldRect;
  mark: FoldRect;
  rest: FoldRect;
  panel: boolean;
  short: boolean;
};

type Side = "left" | "right" | "bottom" | "top";

/** Seal width as a share of the envelope's width. */
const SEAL = 0.28;
const ease = cubicBezier(0.45, 0, 0.3, 1);
/** Gentle at its fastest, so a flap never jumps between frames. */
const flapEase = cubicBezier(0.37, 0, 0.63, 1);

/* Triangles in a 100x100 box, apex at the envelope's centre. `edge` is the lit crease. */
const BACKS: Record<
  Side,
  { fill: string; edge: string; from: string; to: string; axis: [number, number, number, number] }
> = {
  left: { fill: "M0 0L100 50L0 100Z", edge: "M0 0L100 50L0 100", from: "#213d61", to: "#3d6190", axis: [0, 0, 1, 0] },
  right: { fill: "M100 0L0 50L100 100Z", edge: "M100 0L0 50L100 100", from: "#1d3758", to: "#385a86", axis: [1, 0, 0, 0] },
  bottom: { fill: "M0 100L50 0L100 100Z", edge: "M0 100L50 0L100 100", from: "#2f5078", to: "#5079a8", axis: [0, 1, 0, 0] },
  top: { fill: "M0 0L50 100L100 0Z", edge: "M0 0L50 100L100 0", from: "#416794", to: "#6690bd", axis: [0, 0, 0, 1] },
};

/** Where each closed flap sits inside the envelope. */
const BACK_BOX: Record<Side, CSSProperties> = {
  left: { left: 0, top: 0, width: "50%", height: "100%" },
  right: { left: "50%", top: 0, width: "50%", height: "100%" },
  bottom: { left: 0, top: "50%", width: "100%", height: "50%" },
  top: { left: 0, top: 0, width: "100%", height: "50%" },
};

function FlapBack({ side }: { side: Side }) {
  const id = `ipf${useId().replace(/\W/g, "")}`;
  const { fill, edge, from, to, axis } = BACKS[side];
  const [x1, y1, x2, y2] = axis;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="block h-full w-full">
      <linearGradient id={id} x1={x1} y1={y1} x2={x2} y2={y2}>
        <stop offset="0" stopColor={from} />
        <stop offset="1" stopColor={to} />
      </linearGradient>
      <path d={fill} fill={`url(#${id})`} />
      <path
        d={edge}
        fill="none"
        stroke="#fff"
        strokeOpacity={side === "top" ? 0.4 : 0.2}
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** The light logo mark, used as the envelope's seal. */
function Seal() {
  return (
    <span className="block rounded-[34%] shadow-[0_2px_10px_rgba(4,10,20,.45)]">
      <BrandLogo tone="inverse" className="w-full" alt="" instant />
    </span>
  );
}

/** The closed envelope at rest. Fills its parent, which should be 3:2. */
export function Envelope() {
  return (
    <div aria-hidden className="relative h-full w-full">
      <div className="absolute inset-0 rounded-[3px] bg-navy-3 shadow-[0_16px_28px_-14px_rgba(12,27,46,.55),0_3px_8px_-3px_rgba(12,27,46,.3)]" />
      {(["left", "right", "bottom", "top"] as const).map((side) => (
        <div key={side} className="absolute" style={BACK_BOX[side]}>
          <FlapBack side={side} />
        </div>
      ))}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{ width: `${SEAL * 100}%` }}
      >
        <Seal />
      </div>
    </div>
  );
}

/* Memoised: typing or a countdown must not redraw six copies of the art mid-fold. */
export const AuthFold = memo(function AuthFold({
  p,
  geometry,
}: {
  p: MotionValue<number>;
  geometry: FoldGeometry;
}) {
  const { art, mark, rest, panel, short } = geometry;
  const W = art.w;
  const H = art.h;
  const cw = Math.round(Math.min(W * 0.56, 360, H * 0.66 * 1.5));
  const ch = Math.round((cw * 2) / 3);
  const x0 = Math.round((W - cw) / 2);
  const y0 = Math.round((H - ch) / 2);
  const x1 = x0 + cw;
  const y1 = y0 + ch;
  const scale = rest.w / cw;
  const seal = cw * SEAL;

  /* Whole envelope: shrink and glide to its resting place. */
  const x = useTransform(p, GLIDE, [0, rest.x + rest.w / 2 - (art.x + W / 2)], { ease });
  const y = useTransform(p, GLIDE, [0, rest.y + rest.h / 2 - (art.y + H / 2)], { ease });
  const s = useTransform(p, GLIDE, [1, scale], { ease });
  const shadow = useTransform(p, SHADOW, [0, 1]);

  /* Logo mark: from its header spot to the middle of the envelope. */
  const sealX = useTransform(p, MARK, [mark.x - art.x + mark.w / 2 - W / 2, 0], { ease });
  const sealY = useTransform(p, MARK, [mark.y - art.y + mark.h / 2 - H / 2, 0], { ease });
  const sealScale = useTransform(p, MARK, [mark.w / seal, 1], { ease });

  /* Flat art over the pieces until they part, so their joins cannot show. */
  const whole = useTransform(p, (v) => (v > 0 ? 0 : 1));
  /* Once the flaps are shut, a plain backing replaces the art behind them. */
  const shut = useTransform(p, (v) => (v < SHUT ? 0 : 1));
  const open = useTransform(p, (v) => (v < SHUT ? 1 : 0));

  const sides = useTransform(p, SIDES, [0, 180], { ease: flapEase });
  const bottom = useTransform(p, BOTTOM, [0, 180], { ease: flapEase });
  const top = useTransform(p, TOP, [0, 180], { ease: flapEase });

  const picture = <AuthWaves variant={panel ? "panel" : "header"} short={short} />;
  const rounded = panel ? "overflow-hidden rounded-[28px]" : undefined;

  /* Once the sides cover it, the centre art's 1px overlap would show as a sliver.
     Any sooner than this and the trim itself shows, as a white line. */
  const trim = useTransform(sides, (a) => (a > 105 ? "inset(0px 2.5px)" : "inset(0px 0px)"));

  /** A window onto the flat art. `poly` is in art coordinates. */
  const piece = (box: FoldRect, poly: [number, number][]): Piece => ({
    box: { left: box.x, top: box.y, width: box.w, height: box.h },
    clip: `polygon(${poly.map(([px, py]) => `${px - box.x}px ${py - box.y}px`).join(",")})`,
    art: (
      <div className={rounded} style={{ position: "absolute", left: -box.x, top: -box.y, width: W, height: H }}>
        {picture}
      </div>
    ),
  });

  /* 1px overlaps hide hairline seams between neighbouring pieces. */
  const centre = piece({ x: x0 - 1, y: y0 - 1, w: cw + 2, h: ch + 2 }, [[x0 - 1, y0 - 1], [x1 + 1, y0 - 1], [x1 + 1, y1 + 1], [x0 - 1, y1 + 1]]);
  const left = piece({ x: 0, y: 0, w: x0, h: H }, [[0, -1], [x0, y0 - 1], [x0, y1 + 1], [0, H + 1]]);
  const right = piece({ x: x1, y: 0, w: W - x1, h: H }, [[W, -1], [x1, y0 - 1], [x1, y1 + 1], [W, H + 1]]);
  const under = piece({ x: 0, y: y1, w: W, h: H - y1 }, [[x0, y1], [x1, y1], [W, H], [0, H]]);
  const over = piece({ x: 0, y: 0, w: W, h: y0 }, [[0, 0], [W, 0], [x1, y0], [x0, y0]]);

  return (
    <div aria-hidden data-auth-fold className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <motion.div
        style={{ position: "absolute", left: art.x, top: art.y, width: W, height: H, x, y, scale: s, willChange: "transform" }}
      >
        <motion.div
          style={{
            position: "absolute",
            left: x0,
            top: y0,
            width: cw,
            height: ch,
            opacity: shadow,
            boxShadow: `0 ${16 / scale}px ${28 / scale}px ${-14 / scale}px rgba(12,27,46,.55), 0 ${3 / scale}px ${8 / scale}px ${-3 / scale}px rgba(12,27,46,.3)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            perspective: Math.max(W, H) * 2.2,
            perspectiveOrigin: `${W / 2}px ${H / 2}px`,
          }}
        >
          <motion.div style={{ position: "absolute", ...centre.box, clipPath: trim, opacity: open }}>
            <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>{centre.art}</div>
          </motion.div>
          <motion.div
            className="bg-navy-3"
            style={{ position: "absolute", left: x0, top: y0, width: cw, height: ch, opacity: shut }}
          />
          <Flap angle={sides} side="left" front={left} back={{ left: x0, top: y0, width: cw / 2, height: ch }} />
          <Flap angle={sides} side="right" front={right} back={{ left: x0 + cw / 2, top: y0, width: cw / 2, height: ch }} />
          <Flap angle={bottom} side="bottom" front={under} back={{ left: x0, top: y0 + ch / 2, width: cw, height: ch / 2 }} />
          <Flap angle={top} side="top" front={over} back={{ left: x0, top: y0, width: cw, height: ch / 2 }} />
          <motion.div className={rounded} style={{ position: "absolute", inset: 0, opacity: whole }}>
            {picture}
          </motion.div>
        </div>
        <motion.div
          style={{
            position: "absolute",
            left: (W - seal) / 2,
            top: (H - seal) / 2,
            width: seal,
            height: seal,
            x: sealX,
            y: sealY,
            scale: sealScale,
          }}
        >
          <Seal />
        </motion.div>
      </motion.div>
    </div>
  );
});

type Piece = { box: CSSProperties; clip: string; art: ReactNode };

/*
 * One flap, as two separate faces on the same hinge: the front starts flat and
 * turns away, the back starts turned away and lands flat. Backface culling
 * swaps them exactly when both are edge-on, whatever the perspective.
 */
const HINGE: Record<Side, { axis: "rotateX" | "rotateY"; sign: 1 | -1; front: string; back: string }> = {
  left: { axis: "rotateY", sign: 1, front: "100% 50%", back: "0% 50%" },
  right: { axis: "rotateY", sign: -1, front: "0% 50%", back: "100% 50%" },
  bottom: { axis: "rotateX", sign: 1, front: "50% 0%", back: "50% 100%" },
  top: { axis: "rotateX", sign: -1, front: "50% 100%", back: "50% 0%" },
};

const FACE: CSSProperties = {
  position: "absolute",
  backfaceVisibility: "hidden",
  WebkitBackfaceVisibility: "hidden",
  willChange: "transform",
};

function Flap({
  angle,
  side,
  front,
  back,
}: {
  angle: MotionValue<number>;
  side: Side;
  front: Piece;
  back: CSSProperties;
}) {
  const hinge = HINGE[side];
  const turnFront = useTransform(angle, (a) => hinge.sign * a);
  const turnBack = useTransform(angle, (a) => hinge.sign * (a - 180));
  return (
    <>
      <motion.div
        data-flap={side}
        style={{ ...FACE, ...front.box, transformOrigin: hinge.front, [hinge.axis]: turnFront }}
      >
        <div style={{ position: "absolute", inset: 0, overflow: "hidden", clipPath: front.clip }}>
          {front.art}
        </div>
      </motion.div>
      <motion.div
        style={{ ...FACE, ...back, transformOrigin: hinge.back, [hinge.axis]: turnBack }}
      >
        <FlapBack side={side} />
      </motion.div>
    </>
  );
}
