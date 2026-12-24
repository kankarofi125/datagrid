"use client";

import { useEffect, useRef } from "react";

/** Tells the opening after sign-in (lib/arrival.ts) that the page is there, then that it works. */
export function Arrived() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => ref.current?.setAttribute("data-arrived", "ready"), []);
  return <span ref={ref} hidden data-arrived="" />;
}
