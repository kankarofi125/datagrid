"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const PREMIUM_EASE = [0.16, 1, 0.3, 1] as const;

type Props = {
  children: ReactNode;
  className?: string;
  /** Stagger delay in ms */
  delay?: number;
  /** once | always */
  once?: boolean;
  as?: "div" | "section" | "li" | "article";
  direction?: "up" | "left" | "right" | "none";
  distance?: number;
};

/**
 * Scroll-triggered reveal. Never hides SSR content at opacity: 0 or blur so
 * first paint on slow mobile connections and tall viewports is always legible.
 */
export function Reveal({
  children,
  className,
  delay = 0,
  once = true,
  as: Tag = "div",
  direction = "up",
  distance = 14,
}: Props) {
  const reduced = useReducedMotion() === true;
  const clamped = Math.min(distance, 16);
  const offset = {
    up: { x: 0, y: clamped },
    left: { x: -clamped, y: 0 },
    right: { x: clamped, y: 0 },
    none: { x: 0, y: 0 },
  }[direction];

  if (reduced) {
    const StaticTag = Tag;
    return (
      <StaticTag data-motion-owned className={className}>
        {children}
      </StaticTag>
    );
  }

  const MotionTag = {
    div: motion.div,
    section: motion.section,
    li: motion.li,
    article: motion.article,
  }[Tag];

  return (
    <MotionTag
      data-motion-owned
      initial={{
        x: offset.x,
        y: offset.y,
      }}
      whileInView={{
        x: 0,
        y: 0,
      }}
      viewport={{ once, amount: "some" }}
      transition={{
        duration: 0.45,
        delay: Math.min(delay, 240) / 1000,
        ease: PREMIUM_EASE,
      }}
      className={className}
    >
      {children}
    </MotionTag>
  );
}

/** Hero load sequence — instant visible first paint with a light GPU lift */
export function HeroEnter({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion() === true;

  if (reduced) {
    return (
      <div data-motion-owned className={cn(className)}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      data-motion-owned
      initial={{ y: 10 }}
      animate={{ y: 0 }}
      transition={{
        duration: 0.45,
        delay: Math.min(delay, 180) / 1000,
        ease: PREMIUM_EASE,
      }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
}
