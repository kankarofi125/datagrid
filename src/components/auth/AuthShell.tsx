"use client";

import {
  animate,
  motion,
  useMotionValue,
  type AnimationPlaybackControls,
} from "framer-motion";
import Link from "next/link";
import {
  Component,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { dealCodeBoxes } from "@/components/auth/AuthCodeField";
import {
  AuthFold,
  Envelope,
  FOLD_SECONDS,
  type FoldGeometry,
} from "@/components/auth/AuthFold";
import {
  AUTH_ART_COLUMN,
  AUTH_ART_FRAME,
  AUTH_HERO_SIZE,
  AUTH_PANEL_ART,
  AuthWaves,
} from "@/components/auth/AuthWaves";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { BROWSER_BAR } from "@/lib/brand-colors";
import { holdBrowserBar } from "@/lib/theme";
import { cn } from "@/lib/cn";
import { resolveMarketingDestination } from "@/lib/domains";

/** The way back is quicker. */
const UNFOLD_SECONDS = 1;
const FADE_OUT_SECONDS = 0.18;
const FADE_IN_SECONDS = 0.32;
/**
 * When the first box leaves the envelope, in seconds into the fold. On desktop
 * the envelope crosses the page first, so it has to be nearly there.
 */
const DEAL_AT = { phone: 1.06, panel: 1.33 };
/** The title waits this long, so most of the boxes are past it when it appears. */
const TITLE_WAIT_SECONDS = 0.38;
/** Between the roomy layout and the one a phone uses while its keyboard is open. */
const GLIDE_MS = 300;
/** How long before the end of the way back the form starts to appear. */
const UNLAND_AT = 0.28 / UNFOLD_SECONDS;

/**
 * Keeps showing what it last rendered while `frozen`, so the outgoing screen can
 * fade out although the page has already swapped its children.
 */
class Hold extends Component<{ frozen: boolean; children: ReactNode }> {
  shouldComponentUpdate(next: { frozen: boolean }) {
    return !next.frozen;
  }
  render() {
    return this.props.children;
  }
}

/** Fades its content in whenever `id` changes (not on first paint). */
function FadeSwap({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(id);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    if (last.current === id) return;
    last.current = id;
    if (reduced) return;
    ref.current?.animate(
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 260, easing: "cubic-bezier(.16,1,.3,1)" }
    );
  }, [id, reduced]);
  return <div ref={ref}>{children}</div>;
}

/**
 * Shared auth chrome (login / signup).
 * `wave`: ribbon header (phone) or ribbon panel (desktop) above/beside the form.
 * `letter`: that art folded into an envelope, with the content centred under it.
 * The form is rendered once; only classes change between the two layouts.
 */
export function AuthShell({
  scene,
  stepKey,
  title,
  description,
  size = "tall",
  progress,
  onBack,
  backLabel = "Back",
  backDisabled,
  footerNote,
  children,
}: {
  scene: "wave" | "letter";
  /** Identifies the wizard step; a change between two letter steps makes the envelope hop. */
  stepKey: string;
  title: string;
  description?: ReactNode;
  size?: "tall" | "short";
  progress?: { labels: string[]; index: number };
  onBack?: () => void;
  backLabel?: string;
  backDisabled?: boolean;
  footerNote?: ReactNode;
  children: ReactNode;
}) {
  const [homeHref, setHomeHref] = useState("/");
  useEffect(() => {
    const resolved = resolveMarketingDestination("/");
    if (resolved !== "/") {
      const frame = requestAnimationFrame(() => setHomeHref(resolved));
      return () => cancelAnimationFrame(frame);
    }
  }, []);

  const reduced = useReducedMotion();
  /** The layout on screen; trails `scene` until the old content has faded. */
  const [shown, setShown] = useState(scene);
  const [fold, setFold] = useState<FoldGeometry | null>(null);
  const shownRef = useRef(scene);
  /** The fold alone. The content has its own values, so neither waits on the other. */
  const p = useMotionValue(scene === "letter" ? 1 : 0);
  const fade = useMotionValue(1);
  const rise = useMotionValue(0);
  const titleFade = useMotionValue(1);
  const titleRise = useMotionValue(0);

  /* The phone's status bar continues the header, then the page. */
  useEffect(() => {
    return holdBrowserBar(shown === "wave" ? BROWSER_BAR.wave : BROWSER_BAR.canvas);
  }, [shown]);

  /* The header keeps the shape it had while leaving for the letter scene. */
  const [waveSize, setWaveSize] = useState(size);
  if (scene === "wave" && waveSize !== size) setWaveSize(size);
  /* A title that wraps on a phone needs more navy under the ribbons. */
  const [longTitle, setLongTitle] = useState(title.length > 19);
  if (scene === "wave" && longTitle !== title.length > 19) setLongTitle(title.length > 19);

  const rootRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLAnchorElement>(null);
  const restRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const glides = useRef<Animation[]>([]);
  const sizeRef = useRef(waveSize);

  useLayoutEffect(() => {
    sizeRef.current = waveSize;
  }, [waveSize]);

  function deal(delay: number) {
    const envelope = restRef.current?.getBoundingClientRect();
    if (contentRef.current && envelope) dealCodeBoxes(contentRef.current, envelope, delay);
  }

  /*
   * A change of scene, in order: old content out, new content mounted, then the
   * fold with nothing else to do, and the new content in as it lands. Starts
   * from wherever things are, so it can be turned round at any moment.
   */
  useLayoutEffect(() => {
    const target = scene === "letter" ? 1 : 0;
    let alive = true;
    let raf = 0;
    const running: AnimationPlaybackControls[] = [];
    const run = (controls: AnimationPlaybackControls) => {
      running.push(controls);
      return controls;
    };
    const nextPaint = () =>
      new Promise<void>((resolve) => {
        raf = requestAnimationFrame(() => {
          raf = requestAnimationFrame(() => resolve());
        });
      });
    let onResize: (() => void) | null = null;
    const stop = () => {
      alive = false;
      cancelAnimationFrame(raf);
      // Stopping advances to "now": after a slow render, stay on the frame last shown.
      const values = [p, fade, rise, titleFade, titleRise];
      const last = values.map((value) => value.get());
      running.forEach((controls) => controls.stop());
      values.forEach((value, i) => value.set(last[i]));
      if (onResize) window.removeEventListener("resize", onResize);
    };
    const show = () => {
      shownRef.current = scene;
      setShown(scene);
    };
    const settle = () => {
      stop();
      p.set(target);
      fade.set(1);
      rise.set(0);
      titleFade.set(1);
      titleRise.set(0);
      show();
      setFold(null);
    };
    const folding = p.get() !== target;
    /* Until the layout is swapped, the overlay stands in for the art and the envelope. */
    const covered = folding || shownRef.current !== scene;
    if (reduced || (!folding && shownRef.current === scene && titleFade.get() === 1)) {
      settle();
      return;
    }

    const measure = (): FoldGeometry | null => {
      const origin = rootRef.current?.getBoundingClientRect();
      const rect = (el: Element | null | undefined) => {
        const r = el?.getBoundingClientRect();
        return r && origin && r.width > 0
          ? { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height }
          : null;
      };
      const art = rect(artRef.current);
      const mark = rect(logoRef.current?.querySelector("span > span"));
      const rest = rect(restRef.current);
      if (!art || !mark || !rest) return null;
      const panel = window.matchMedia("(min-width: 1024px)").matches;
      return { art, mark, rest, panel, short: sizeRef.current === "short" };
    };
    if (folding) window.scrollTo({ top: 0, behavior: "instant" });
    glides.current.forEach((glide) => glide.cancel());
    const first = covered ? measure() : null;
    if (covered && !first) {
      settle();
      return;
    }
    // The overlay has to be in the same paint as the hidden flat art.
    setFold(first);

    /* A keyboard changes the height: aim again. A new width: jump to the end. */
    const width = window.innerWidth;
    onResize = () => {
      if (window.innerWidth !== width) return settle();
      if (!covered) return;
      const next = measure();
      if (next) setFold(next);
      else settle();
    };
    window.addEventListener("resize", onResize);

    let arriving: Promise<unknown> | null = null;
    const arrive = () => {
      // Boxes already part visible (turned round early) stay where they are.
      const dealing = scene === "letter" && fade.get() === 0;
      if (dealing) deal(0);
      const arrival = (value: number, delay = 0) =>
        ({ duration: FADE_IN_SECONDS * (1 - value), delay, ease: "easeOut" }) as const;
      const body = arrival(fade.get());
      const heading = arrival(titleFade.get(), dealing ? TITLE_WAIT_SECONDS : 0);
      arriving = Promise.all([
        run(animate(fade, 1, body)),
        run(animate(rise, 0, body)),
        run(animate(titleFade, 1, heading)),
        run(animate(titleRise, 0, heading)),
      ]);
    };

    void (async () => {
      // Let the overlay paint before anything moves.
      await nextPaint();
      if (!alive) return;
      if (shownRef.current !== scene) {
        const out = { duration: FADE_OUT_SECONDS * fade.get(), ease: "easeIn" } as const;
        await Promise.all([run(animate(fade, 0, out)), run(animate(titleFade, 0, out))]);
        if (!alive) return;
        // Mounting a step is slow on a phone: do it while nothing is moving.
        flushSync(show);
        rise.set(14);
        titleRise.set(14);
        await nextPaint();
        if (!alive) return;
      }
      if (folding) {
        const forward = target === 1;
        const full = forward ? FOLD_SECONDS : UNFOLD_SECONDS;
        const dealAt = (first?.panel ? DEAL_AT.panel : DEAL_AT.phone) / FOLD_SECONDS;
        await run(
          animate(p, target, {
            duration: full * Math.abs(target - p.get()),
            ease: "linear",
            onUpdate: (v) => {
              if (alive && !arriving && (forward ? v >= dealAt : v <= UNLAND_AT)) arrive();
            },
          })
        );
        if (!alive) return;
      }
      if (!arriving) arrive();
      await arriving;
      if (alive) settle();
    })();

    return stop;
  }, [scene, reduced, p, fade, rise, titleFade, titleRise]);

  /*
   * On a small phone the open keyboard leaves room only for the tighter layout.
   * Glide into it and back, so the page does not jump when the keyboard moves.
   */
  const resting = fold === null;
  useEffect(() => {
    const root = rootRef.current;
    if (reduced || !resting || !root) return;
    const parts = [artRef.current, restRef.current, headingRef.current, contentRef.current];
    const measure = () => {
      const top = root.getBoundingClientRect().top;
      return parts.map((part) => {
        const r = part?.getBoundingClientRect();
        return r ? { y: r.top - top, w: r.width, h: r.height } : null;
      });
    };
    let last = measure();
    const remember = () => {
      last = measure();
    };
    const glide = () => {
      glides.current.forEach((run) => run.cancel());
      const from = last;
      last = measure();
      glides.current = parts.flatMap((part, i) => {
        const a = from[i];
        const b = last[i];
        if (!part || !a?.h || !b?.h) return [];
        // The art stretches from the top edge, the envelope shrinks in place, the rest only moves.
        const start =
          part === artRef.current
            ? `scaleY(${a.h / b.h})`
            : part === restRef.current
              ? `translateY(${a.y + a.h / 2 - b.y - b.h / 2}px) scale(${a.w / b.w})`
              : `translateY(${a.y - b.y}px)`;
        const transformOrigin = part === artRef.current ? "50% 0%" : "50% 50%";
        return part.animate(
          [
            { transform: start, transformOrigin },
            { transform: "none", transformOrigin },
          ],
          { duration: GLIDE_MS, easing: "cubic-bezier(.3,.7,.2,1)" }
        );
      });
    };
    // The keyboard follows the cursor, so these come just before the layout changes.
    root.addEventListener("focusin", remember);
    root.addEventListener("focusout", remember);
    const tight = window.matchMedia("(max-height: 480px)");
    tight.addEventListener("change", glide);
    return () => {
      root.removeEventListener("focusin", remember);
      root.removeEventListener("focusout", remember);
      tight.removeEventListener("change", glide);
    };
  }, [reduced, resting, shown]);

  /* A small hop when one envelope step follows another. */
  const lastStep = useRef({ scene, stepKey });
  useLayoutEffect(() => {
    const last = lastStep.current;
    lastStep.current = { scene, stepKey };
    if (reduced || last.stepKey === stepKey) return;
    if (last.scene !== "letter" || scene !== "letter" || p.get() !== 1) return;
    restRef.current?.animate(
      [
        { transform: "translateY(0)" },
        { transform: "translateY(-12px) rotate(-3deg)", offset: 0.35 },
        { transform: "translateY(2px)", offset: 0.75 },
        { transform: "translateY(0)" },
      ],
      { duration: 480, easing: "ease-out" }
    );
    deal(120);
  }, [scene, stepKey, reduced, p]);

  const frozen = shown !== scene;
  const letter = shown === "letter";
  const moving = fold !== null;

  const pill =
    "pointer-events-auto inline-flex min-h-11 items-center gap-1.5 rounded-full text-[13px] font-medium transition-colors disabled:opacity-50";
  const pillWave =
    "border border-white/15 bg-navy/70 pl-3 pr-4 text-white hover:bg-navy lg:border-line lg:bg-card lg:text-ink lg:shadow-soft lg:hover:bg-well";
  const pillLetter = "-ml-3 px-3 text-ink hover:bg-well";
  const back = (className: string) => (
    <button
      type="button"
      onClick={onBack}
      disabled={backDisabled}
      className={cn(pill, className)}
    >
      <Icon name="arrow-left" size={16} />
      {backLabel}
    </button>
  );

  return (
    <div
      ref={rootRef}
      data-auth-step={stepKey}
      className={cn(
        "relative flex min-h-dvh flex-col overflow-x-clip bg-canvas",
        AUTH_HERO_SIZE[waveSize],
        AUTH_PANEL_ART,
        longTitle &&
          "[@media(max-width:639px)_and_(min-height:481px)]:[--dg-squeeze:0.6]!",
        "[--env-w:108px] [--env-top:calc(env(safe-area-inset-top,0px)+4.5rem)] lg:[--env-top:max(6rem,14dvh)]",
        // Keyboard open on a phone: the envelope moves up between Back and the progress bar.
        "[@media(max-height:480px)]:[--env-w:72px] [@media(max-height:480px)]:[--env-top:calc(env(safe-area-inset-top,0px)+0.75rem)]"
      )}
    >
      {/* Art. Always laid out, so the fold can measure it from either state. */}
      <div aria-hidden className={AUTH_ART_COLUMN}>
        <div className={AUTH_ART_FRAME}>
          <div
            ref={artRef}
            className={cn(
              "h-full w-full lg:overflow-hidden lg:rounded-[28px] dark:lg:ring-1 dark:lg:ring-white/10",
              (letter || moving) && "invisible"
            )}
          >
            <div className="h-full lg:hidden">
              <AuthWaves variant="header" short={waveSize === "short"} intro="play" />
            </div>
            <div className="hidden h-full lg:block">
              <AuthWaves variant="panel" intro="play" />
            </div>
          </div>
        </div>
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 h-0">
        <motion.a
          ref={logoRef}
          href={homeHref}
          aria-label="DataGrid home"
          style={{ opacity: fade }}
          className={cn(
            "pointer-events-auto absolute left-5 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] inline-flex min-h-11 items-center rounded-control sm:left-6 lg:left-12 lg:top-12",
            letter && "invisible",
            // On the way back the mark flies in from the envelope. On the way out it stays
            // under the overlay's own copy, so there is never a frame without one.
            moving && scene === "wave" && "[&>span>span:first-child]:invisible"
          )}
        >
          <BrandLogo variant="lockup" tone="inverse" priority />
        </motion.a>

        <motion.div
          style={{ opacity: fade }}
          inert={frozen}
          className="absolute inset-x-0 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] px-5 sm:px-6 lg:top-6 lg:px-8"
        >
          <Hold frozen={frozen}>
            <div className="flex min-h-11 items-center gap-2">
              {letter && onBack && back(pillLetter)}
              <div className="ml-auto flex items-center gap-2">
                {progress && <Progress {...progress} wave={!letter} />}
                {!letter &&
                  (onBack ? (
                    back(pillWave)
                  ) : (
                    <a
                      href={homeHref}
                      className={cn(pill, pillWave, progress && "max-[379px]:min-w-11 max-[379px]:justify-center max-[379px]:px-0!")}
                    >
                      <Icon name="arrow-left" size={16} />
                      {/* Sign-up on the narrowest phones: make room for the steps. */}
                      <span className={cn(progress && "max-[379px]:sr-only")}>Home</span>
                    </a>
                  ))}
              </div>
            </div>
          </Hold>
        </motion.div>
      </header>

      {/* The envelope's resting place, and the fold's target. */}
      <div
        aria-hidden
        data-envelope
        className="pointer-events-none absolute left-1/2 top-[var(--env-top)] ml-[calc(var(--env-w)/-2)] h-[calc(var(--env-w)*2/3)] w-[var(--env-w)]"
      >
        <div ref={restRef} className={cn("h-full w-full", (!letter || moving) && "invisible")}>
          <Envelope />
        </div>
      </div>

      <main className={cn("flex flex-1 flex-col", !letter && "lg:grid lg:grid-cols-2")}>
        <motion.div
          style={{ opacity: titleFade, y: titleRise }}
          className={cn(
            "relative z-20",
            letter
              ? "mx-auto w-full max-w-[448px] px-6 pt-[calc(var(--env-top)+var(--env-w)*2/3+1.5rem)] text-center [@media(max-height:480px)]:pt-[calc(var(--env-top)+var(--env-w)*2/3+0.5rem)]"
              : cn(
                  "pointer-events-none flex h-[var(--hero)] flex-col justify-end px-6 sm:max-lg:mx-auto sm:max-lg:w-full sm:max-lg:max-w-[448px] lg:sticky lg:top-0 lg:h-dvh lg:min-h-[592px] lg:self-start lg:px-12 lg:pb-14 xl:px-14 xl:pb-16",
                  waveSize === "short" ? "pb-7" : "pb-12",
                  "[@media(max-height:480px)]:pb-4"
                )
          )}
        >
          <div ref={headingRef}>
            <Hold frozen={frozen}>
              <FadeSwap id={title}>
                <h1
                  className={cn(
                    "font-semibold tracking-[-0.03em]",
                    letter
                      ? "text-[26px] leading-tight text-navy lg:text-[32px] [@media(max-height:480px)]:text-xl"
                      : cn(
                          "text-white lg:max-w-[11em] lg:text-[40px] lg:leading-[1.08] xl:text-[52px]",
                          waveSize === "short" ? "text-[24px] leading-tight" : "text-[30px] leading-[1.15]",
                          "[@media(max-height:480px)]:text-xl",
                          longTitle && "max-sm:text-[26px]"
                        )
                  )}
                >
                  {title}
                </h1>
                {/* Keeps its height when empty, so nothing below moves while a code is checked. */}
                <div
                  className={cn(
                    "text-pretty text-sm leading-relaxed",
                    letter
                      ? "mx-auto mt-2 min-h-[3.25em] max-w-[24em] text-ink/70 lg:text-[15px] [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:text-xs"
                      : "mt-1 min-h-[1.625em] max-w-[22em] text-steel-light lg:mt-4 lg:max-w-[26em] lg:text-base [@media(max-height:480px)]:sr-only"
                  )}
                >
                  {description}
                </div>
              </FadeSwap>
            </Hold>
          </div>
        </motion.div>

        <motion.div
          style={{ opacity: fade, y: rise }}
          inert={frozen}
          className={cn(
            "relative z-20 flex min-w-0 flex-1 flex-col pb-[max(1.25rem,env(safe-area-inset-bottom))]",
            !letter && "lg:min-h-dvh lg:pt-20"
          )}
        >
          <div
            className={cn(
              "mx-auto w-full max-w-[448px] px-5 sm:px-6",
              letter
                ? "pt-6 lg:pt-8 [@media(max-height:480px)]:pt-3"
                : cn("lg:my-auto lg:pt-0", waveSize === "short" ? "pt-3" : "pt-5", "[@media(max-height:480px)]:pt-2")
            )}
          >
            <div ref={contentRef}>
              <Hold frozen={frozen}>{children}</Hold>
            </div>
          </div>
          <Hold frozen={frozen}>
            {footerNote ? <footer className="mt-auto px-5 pt-6 sm:px-6">{footerNote}</footer> : null}
          </Hold>
        </motion.div>
      </main>

      {fold && <AuthFold p={p} geometry={fold} />}
    </div>
  );
}

function Progress({
  labels,
  index,
  wave,
}: {
  labels: string[];
  index: number;
  wave: boolean;
}) {
  return (
    <p
      className={cn(
        "flex h-7 items-center gap-1 rounded-full",
        wave && "bg-navy/70 px-2 lg:bg-transparent lg:px-0"
      )}
    >
      <span className="sr-only">
        Step {index + 1} of {labels.length}: {labels[index]}
      </span>
      {labels.map((label, i) => (
        <span
          key={label}
          aria-hidden
          className={cn(
            "h-1 rounded-full transition-colors",
            i === index ? "w-4 sm:w-6" : "w-2 sm:w-3.5",
            i <= index ? "bg-brand" : wave ? "bg-white/35 lg:bg-line-strong" : "bg-line-strong"
          )}
        />
      ))}
    </p>
  );
}

export function AuthLegalFooter({ className }: { className?: string }) {
  return (
    <p
      className={cn(
        "mx-auto max-w-[440px] text-center text-xs leading-relaxed text-ink/65",
        className
      )}
    >
      By continuing, you agree to the{" "}
      <Link href="/terms" className="font-semibold text-brand hover:underline">
        Terms of Service
      </Link>{" "}
      and acknowledge the{" "}
      <Link href="/privacy" className="font-semibold text-brand hover:underline">
        Privacy Policy
      </Link>
      .
    </p>
  );
}

/** Secondary text action under primary CTA — meets 44px touch height on mobile. */
export function AuthTextAction({
  children,
  onClick,
  disabled,
  loading = false,
  tone = "brand",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  /** Marks the action in flight (spinner + aria-busy). */
  loading?: boolean;
  tone?: "brand" | "muted";
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={onClick}
      className={cn(
        "num inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control text-center text-[13px] font-semibold transition-colors hover:bg-well disabled:pointer-events-none disabled:opacity-50",
        tone === "brand" && "text-brand",
        tone === "muted" && "text-ink/65",
        className
      )}
    >
      {loading && <Spinner className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

/** Soft status / notice banner used in auth forms. */
export function AuthNotice({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "success" | "danger";
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-control px-3.5 py-3 text-[13px] leading-relaxed",
        tone === "success" && "bg-success-soft text-success",
        tone === "info" && "bg-info-soft text-info",
        tone === "danger" && "bg-danger-soft text-danger"
      )}
      role={tone === "danger" ? "alert" : "status"}
    >
      <Icon
        name={tone === "success" ? "check-circle" : tone === "danger" ? "alert" : "info"}
        size={16}
        className="mt-0.5"
      />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

/** Code validity countdown under an OTP field. */
export function AuthCodeExpiry({
  remainingSec,
  active,
}: {
  remainingSec: number;
  active: boolean;
}) {
  if (!active) return null;
  const expired = remainingSec <= 0;
  const s = Math.max(0, remainingSec);
  return (
    <p
      className={cn(
        "num flex items-center justify-center gap-1.5 rounded-control px-3 py-2 text-xs font-medium",
        expired ? "bg-danger-soft text-danger" : "bg-well text-ink/65"
      )}
      role="status"
      aria-live="polite"
    >
      <Icon name={expired ? "alert" : "clock"} size={14} />
      {expired
        ? "Code expired. Request a new one."
        : `Code expires in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`}
    </p>
  );
}
