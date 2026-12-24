"use client";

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
    <main className="px-3 py-3 lg:px-gutter lg:py-gutter" role="alert">
      <section className="surface rise flex min-h-[60vh] flex-col justify-between gap-10 p-6 lg:p-10">
        <span className="grid h-14 w-14 place-items-center rounded-[16px] bg-danger-soft text-danger">
          <Icon name="alert" size={26} />
        </span>
        <div>
          <h1 className="display max-w-[12em] text-[clamp(2rem,6vw,3.5rem)] text-ink">This page didn&apos;t load</h1>
          <p className="mt-3 max-w-md text-base leading-normal text-ink/72">
            {homeHref === "/dashboard"
              ? "Try again. If you were making a payment, check your activity before you pay again."
              : "Try again, or go back and continue from there."}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button size="lg" onClick={reset}>Try again</Button>
            <ButtonLink href={homeHref} variant="soft" size="lg">
              {homeLabel}
            </ButtonLink>
          </div>
          {error.digest && <p className="num mt-5 text-[13px] text-ink/65">Reference {error.digest}</p>}
        </div>
      </section>
    </main>
  );
}
