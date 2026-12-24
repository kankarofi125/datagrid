"use client";

import { motion } from "framer-motion";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

export function RouteErrorPanel({
  error,
  reset,
  homeHref = "/dashboard",
  homeLabel = "Back to dashboard",
}: {
  error: Error & { digest?: string };
  reset: () => void;
  homeHref?: string;
  homeLabel?: string;
}) {
  return (
    <main className="grid min-h-[60vh] place-items-center px-4 py-10" role="alert">
      <motion.section
        initial={{ y: 8 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="surface w-full max-w-md p-5 sm:p-6"
      >
        <span className="icon-tile bg-danger-soft text-danger">
          <Icon name="alert" />
        </span>
        <h1 className="mt-4 text-xl font-semibold tracking-[-0.015em] text-ink">
          This page didn&apos;t load
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/72">
          {homeHref === "/dashboard"
            ? "Try again. If you were making a payment, check your activity before you pay again."
            : "Try again, or go back and continue from there."}
        </p>
        {error.digest && (
          <p className="num mt-3 text-xs text-ink/60">Reference {error.digest}</p>
        )}
        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          <Button onClick={reset}>Try again</Button>
          <ButtonLink href={homeHref} variant="ghost">
            {homeLabel}
          </ButtonLink>
        </div>
      </motion.section>
    </main>
  );
}
