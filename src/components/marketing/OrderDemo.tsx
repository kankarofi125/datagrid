"use client";

import { useEffect, useRef, useState } from "react";
import { Squares } from "@/components/ui/Squares";
import { cn } from "@/lib/cn";

const STEPS = ["Paid from your wallet", "Sent to the provider", "Waiting for the network", "Delivered"];

/** How an order is shown in the app: the four squares fill one by one. */
export function OrderDemo({ stacked = false }: { stacked?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(4);

  useEffect(() => {
    const still =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.classList.contains("low-data");
    if (still || !ref.current) return;
    let seen = false;
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
    });
    watch.observe(ref.current);
    // Delivered stays a little longer than the others.
    let hold = 0;
    const timer = window.setInterval(() => {
      if (!seen || document.hidden) return;
      setStep((now) => {
        if (now < 4) return now + 1;
        hold = (hold + 1) % 3;
        return hold ? 4 : 1;
      });
    }, 1300);
    return () => {
      window.clearInterval(timer);
      watch.disconnect();
    };
  }, []);

  return (
    <div ref={ref} className={cn("flex flex-1 flex-col justify-between gap-6", !stacked && "lg:flex-row lg:items-end")}>
      <div className={cn("order-2", !stacked && "lg:order-1")}>
        <p className="display text-[clamp(1.375rem,5.8vw,2rem)] lg:text-[clamp(2rem,2.9vw,3.25rem)]">
          Every order, followed to the end
        </p>
        <p className="mt-3 max-w-sm text-base text-ink/72 max-lg:hidden">
          If it fails, the money goes back to your wallet by itself.
        </p>
      </div>
      <div
        role="img"
        aria-label={`Example of an order: ${STEPS.join(", ")}`}
        className={cn(
          "order-1 flex shrink-0 items-center gap-3 lg:flex-col lg:items-start",
          !stacked && "lg:order-2 lg:w-[13.5rem]"
        )}
      >
        <Squares lit={step as 1 | 2 | 3 | 4} className="text-[3.25rem] lg:text-[7rem]" />
        <span className="text-[13px] font-semibold leading-tight lg:text-[15px]">{STEPS[step - 1]}</span>
      </div>
    </div>
  );
}
