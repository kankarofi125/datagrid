"use client";

import { useEffect } from "react";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const MAX_STAGGERED = 5;

/** Starting frame for each `data-reveal` value. The end is the element's own style. */
function startFrame(kind: string | undefined, distance: number): Keyframe {
  switch (kind) {
    case "left":
      return { opacity: 0, transform: `translateX(${-distance}px)` };
    case "right":
      return { opacity: 0, transform: `translateX(${distance}px)` };
    case "pop":
      return { opacity: 0, transform: "scale(0.9)" };
    case "line-x":
      return { transform: "scaleX(0)" };
    case "line-y":
      return { transform: "scaleY(0)" };
    default:
      return { opacity: 0, transform: `translateY(${distance}px)` };
  }
}

/**
 * Where the element rests, from the top of the screen. `getBoundingClientRect`
 * includes transforms, so a card still rising into view would count as below it.
 */
function restingTop(element: HTMLElement) {
  let top = -window.scrollY;
  let node: Element | null = element;
  while (node instanceof HTMLElement) {
    top += node.offsetTop;
    node = node.offsetParent;
  }
  return top;
}

/**
 * Reveals `data-reveal` elements as they are scrolled to. Mounted once, in the
 * root layout.
 *
 * Only what is still below the screen is hidden, and only from here, so without
 * JavaScript, with reduced motion or in low-data mode everything simply shows.
 * It uses paused Web Animations: no class or inline style touches the element,
 * and nothing (stacking context, containing block) is left once it has played.
 * What is on screen from the start uses `.rise` in globals.css instead.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const waiting = new Map<HTMLElement, Animation>();

    const release = (element: HTMLElement) => {
      observer.unobserve(element);
      waiting.delete(element);
    };
    const releaseAll = () => {
      waiting.forEach((animation, element) => {
        animation.cancel();
        release(element);
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        let order = 0;
        for (const entry of entries) {
          const element = entry.target as HTMLElement;
          const animation = waiting.get(element);
          if (!animation || !entry.isIntersecting) continue;
          if (entry.intersectionRatio < 0.12 && entry.intersectionRect.height < 120) continue;
          release(element);
          const inApp = element.closest(".app-canvas") !== null;
          const step = Math.min(order++, MAX_STAGGERED) * (inApp ? 45 : 70);
          animation.effect?.updateTiming({
            delay: step + Number(element.dataset.revealDelay || 0),
          });
          animation.play();
        }
      },
      // The huge top margin counts everything above the screen as seen, so a jump
      // to an anchor never leaves a gap behind it.
      { rootMargin: "100000px 0px 0px 0px", threshold: [0, 0.02, 0.05, 0.12] }
    );

    const prepare = (element: HTMLElement) => {
      if (waiting.has(element) || element.closest("dialog, [role='dialog']")) return;
      const isHtml = element instanceof HTMLElement;
      if (isHtml && element.offsetWidth === 0) return;
      const top = isHtml ? restingTop(element) : (element as Element).getBoundingClientRect().top;
      if (top < window.innerHeight) return;
      const inApp = element.closest(".app-canvas") !== null;
      const animation = element.animate([startFrame(element.dataset.reveal, inApp ? 12 : 24), {}], {
        duration: inApp ? 380 : 620,
        easing: EASE,
        fill: "backwards",
      });
      animation.pause();
      waiting.set(element, animation);
      observer.observe(element);
    };

    const scan = (root: ParentNode) => {
      if (reduced.matches || document.documentElement.classList.contains("low-data")) return;
      if (root instanceof HTMLElement && root.dataset.reveal !== undefined) prepare(root);
      root.querySelectorAll<HTMLElement>("[data-reveal]").forEach(prepare);
    };

    scan(document);
    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement && node.isConnected) scan(node);
        });
      }
      waiting.forEach((animation, element) => {
        if (element.isConnected) return;
        animation.cancel();
        release(element);
      });
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    window.addEventListener("beforeprint", releaseAll);
    reduced.addEventListener("change", releaseAll);
    return () => {
      mutations.disconnect();
      window.removeEventListener("beforeprint", releaseAll);
      reduced.removeEventListener("change", releaseAll);
      releaseAll();
      observer.disconnect();
    };
  }, []);

  return null;
}
