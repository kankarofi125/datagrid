import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "skeleton skeleton-shimmer",
        className
      )}
      aria-hidden
      {...props}
    />
  );
}

export function SkeletonText({
  lines = 3,
  className,
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className={cn("h-3", i === lines - 1 ? "w-2/3" : "w-full")}
        />
      ))}
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-card border border-line bg-card p-3.5",
        className
      )}
    >
      <Skeleton className="h-3 w-20" />
      <Skeleton className="mt-3 h-6 w-28" />
      <Skeleton className="mt-2 h-3 w-full" />
    </div>
  );
}

export function SkeletonKpiGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-card border border-line bg-card p-3.5 lg:p-4"
        >
          <Skeleton className="h-2.5 w-16" />
          <Skeleton className="mt-3 h-7 w-24" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({ rows = 6 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-card">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={cn(
            "flex items-center justify-between gap-3 px-3.5 py-3 lg:px-4",
            i > 0 && "border-t border-line"
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-2.5 w-3/5" />
            </div>
          </div>
          <div className="shrink-0 space-y-1.5 text-right">
            <Skeleton className="ml-auto h-3.5 w-16" />
            <Skeleton className="ml-auto h-2.5 w-12" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({
  rows = 8,
  cols = 5,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-card">
      <div className="flex gap-3 border-b border-line bg-ink/[0.03] px-4 py-2.5">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-2.5 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="flex gap-3 border-b border-line px-4 py-3.5 last:border-0"
        >
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className="h-3 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonChart({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-card border border-line bg-card p-4",
        className
      )}
    >
      <Skeleton className="h-2.5 w-28" />
      <Skeleton className="mt-2 h-2 w-40" />
      <div className="mt-6 flex h-32 items-end gap-1.5">
        {Array.from({ length: 12 }).map((_, i) => (
          <Skeleton
            key={i}
            className="flex-1 rounded-t-sm"
            style={{ height: `${30 + ((i * 17) % 70)}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/** Mirrors CheckoutLayout: form cards, order summary and the mobile total bar. */
function FormSkeletonBody() {
  return (
    <div className="px-3.5 pb-28 pt-4 sm:px-5 lg:px-7 lg:pb-8 lg:pt-5 xl:px-9">
      <div className="grid max-w-6xl grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <div className="surface space-y-4 p-4 sm:p-5 lg:p-6">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-12 w-full rounded-control" />
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-12 w-full rounded-control" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-[46px] w-3/4 rounded-control" />
            </div>
          </div>
          <div className="surface space-y-4 p-4 sm:p-5 lg:p-6">
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-36 w-full rounded-control" />
          </div>
        </div>
        <div className="surface min-h-[407px] self-start p-4 sm:p-5 lg:col-span-5 lg:min-h-[468px] lg:p-6">
          <Skeleton className="h-6 w-32" />
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex justify-between border-b border-line py-3 last:border-0">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
          <Skeleton className="mt-3 h-16 w-full rounded-control" />
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom,0px))] z-30 flex items-center gap-4 border-t border-line bg-card px-4 pb-6 pt-3 lg:hidden">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-6 w-16" />
        </div>
        <Skeleton className="h-12 w-[46%] max-w-52 rounded-control" />
      </div>
    </div>
  );
}

export type SkeletonPageVariant =
  | "dashboard"
  | "wallet"
  | "service"
  | "form"
  /** Neutral heading and cards: help centre, agent console. */
  | "panel"
  | "history"
  | "receipt"
  | "referrals"
  | "list"
  | "analytics"
  | "admin"
  | "adminAnalytics"
  | "adminTable"
  | "adminCards"
  | "adminSplit"
  | "adminForm"
  | "adminOrderDetail";

export function SkeletonPage({
  variant = "dashboard",
}: {
  variant?: SkeletonPageVariant;
}) {
  if (variant === "wallet") {
    return (
      <div className="mx-auto max-w-[1320px] px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9" aria-busy="true" aria-label="Loading wallet">
        <span className="sr-only">Loading wallet</span>
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:items-start lg:gap-5">
          <div className="contents lg:col-span-7 lg:flex lg:flex-col lg:gap-5 xl:col-span-8">
            <div className="bezel order-1">
              <div className="bezel-inner forest-card p-5 lg:p-7">
                <Skeleton className="h-4 w-28 bg-white/15" />
                <Skeleton className="mt-4 h-10 w-52 bg-white/15" />
                <div className="mt-6 grid grid-cols-2 gap-2.5 sm:flex">
                  <Skeleton className="h-11 rounded-control bg-white/25 sm:w-36" />
                  <Skeleton className="h-11 rounded-control bg-white/15 sm:w-36" />
                </div>
              </div>
            </div>
            <Skeleton className="order-2 h-[52px] w-full rounded-control lg:h-10" />
            <div className="order-3">
              <SkeletonList rows={5} />
            </div>
          </div>
          <div className="contents lg:col-span-5 lg:flex lg:flex-col lg:gap-5 xl:col-span-4">
            <div className="surface order-4 space-y-4 p-5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-control" />
                <Skeleton className="h-4 w-32" />
              </div>
              <Skeleton className="h-32 w-full rounded-control" />
              <Skeleton className="h-3 w-4/5" />
            </div>
            <div className="surface order-5 space-y-3 p-5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === "service") {
    return (
      <div aria-busy="true" aria-label="Loading services">
        <span className="sr-only">Loading services</span>
        <div className="px-3.5 pt-4 sm:px-5 lg:px-7 lg:pt-6 xl:px-9">
          <div className="max-w-6xl">
            <Skeleton className="h-[30px] w-36 lg:h-[35px] lg:w-44" />
            <Skeleton className="mt-1 h-5 w-64" />
            <div className="-mx-3.5 mt-3 flex gap-2 overflow-hidden px-3.5 py-1 sm:-mx-5 sm:px-5 lg:mx-0 lg:grid lg:grid-cols-6 lg:px-0">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="surface flex min-h-[4.5rem] w-[5.25rem] shrink-0 flex-col items-center justify-center gap-2 rounded-[14px] lg:w-auto"
                >
                  <Skeleton className="h-6 w-6" />
                  <Skeleton className="h-3 w-12" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <FormSkeletonBody />
      </div>
    );
  }

  if (variant === "form") {
    return (
      <div aria-busy="true" aria-label="Loading form">
        <span className="sr-only">Loading form</span>
        <FormSkeletonBody />
      </div>
    );
  }

  if (variant === "panel") {
    return (
      <div
        className="space-y-4 px-4 pb-8 pt-4 sm:px-6 lg:space-y-5 lg:px-8 lg:py-8 xl:px-10"
        aria-busy="true"
        aria-label="Loading"
      >
        <span className="sr-only">Loading page</span>
        <div>
          <Skeleton className="h-8 w-48" />
          <Skeleton className="mt-2 h-4 w-full max-w-md" />
          <Skeleton className="mt-2 h-4 w-1/2 max-w-xs" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3 lg:gap-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="surface flex h-[76px] items-center gap-3 p-4">
              <Skeleton className="h-10 w-10 rounded-control" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-12 lg:gap-5">
          <div className="surface space-y-4 p-5 lg:col-span-7 lg:p-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-12 w-full rounded-control" />
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
          <div className="surface space-y-4 p-5 lg:col-span-5 lg:p-6">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-12 w-full rounded-control" />
            <Skeleton className="h-24 w-full rounded-control" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "history") {
    return (
      <div className="mx-auto max-w-[1320px] px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9" aria-busy="true" aria-label="Loading activity">
        <span className="sr-only">Loading activity</span>
        <div className="mb-4 space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row">
            <Skeleton className="h-12 w-full rounded-control lg:h-11 lg:flex-1" />
            <Skeleton className="hidden h-11 w-[26rem] rounded-control lg:block" />
            <Skeleton className="hidden h-11 w-32 rounded-control lg:block" />
          </div>
          {[0, 1].map((row) => (
            <div key={row} className="flex gap-2 overflow-hidden lg:hidden">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-11 w-24 shrink-0 rounded-full" />
              ))}
            </div>
          ))}
          <Skeleton className="h-3 w-64" />
        </div>
        <div className="lg:hidden">
          <SkeletonList rows={7} />
        </div>
        <div className="hidden lg:block">
          <SkeletonTable rows={9} cols={4} />
        </div>
      </div>
    );
  }

  if (variant === "receipt") {
    return (
      <div className="mx-auto max-w-[30rem] px-4 py-4 sm:px-5 lg:max-w-[1000px] lg:px-7 lg:py-6 xl:px-9" aria-busy="true" aria-label="Loading receipt">
        <span className="sr-only">Loading receipt</span>
        <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
          <div className="surface p-5 sm:p-7">
            <div className="flex items-center justify-between">
              <Skeleton className="h-9 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
            <div className="mt-6 flex flex-col items-center gap-3">
              <Skeleton className="h-16 w-16 rounded-full" />
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-10 w-36" />
              <Skeleton className="h-3 w-56" />
            </div>
            <div className="mt-6 border-t-2 border-dashed border-line pt-2">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="flex justify-between gap-4 border-b border-line py-3 last:border-0">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-32" />
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <div className="surface space-y-4 p-5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
            <Skeleton className="h-12 w-full rounded-control" />
            <div className="grid grid-cols-2 gap-2.5">
              <Skeleton className="h-11 rounded-control" />
              <Skeleton className="h-11 rounded-control" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === "referrals") {
    return (
      <div
        className="mx-auto max-w-6xl px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9"
        aria-busy="true"
        aria-label="Loading referrals"
      >
        <span className="sr-only">Loading referrals</span>
        <div className="grid items-start gap-4 lg:grid-cols-12 lg:gap-5">
          <div className="min-w-0 space-y-4 lg:col-span-8 lg:space-y-5">
            <div className="bezel">
              <div className="bezel-inner forest-card p-5 lg:p-7">
                <Skeleton className="h-5 w-32 bg-white/10" />
                <Skeleton className="mt-1 h-10 w-52 bg-white/15 lg:h-12" />
                <Skeleton className="mt-4 h-[65px] w-full rounded-control bg-white/10 lg:h-[46px]" />
                <div className="mt-4 grid grid-cols-2 gap-3 sm:flex">
                  <Skeleton className="h-11 rounded-control bg-white/20 sm:w-32" />
                  <Skeleton className="h-11 rounded-control bg-white/10 sm:w-36" />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 lg:gap-5 xl:grid-cols-3">
              {["col-span-2 h-[142px] sm:col-span-1 lg:col-span-2 lg:h-[130px] xl:col-span-1", "", ""].map((span, i) => (
                <div key={i} className={cn("surface p-5", span)}>
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="mt-2 h-7 w-20" />
                  {i === 0 && <Skeleton className="mt-3 h-6 w-28 lg:h-4" />}
                </div>
              ))}
            </div>
            <div className="surface p-5">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="mx-auto mt-6 h-10 w-10 rounded-control" />
              <Skeleton className="mx-auto mt-4 h-4 w-3/4 max-w-xs" />
              <Skeleton className="mx-auto mb-3 mt-2 h-4 w-32" />
            </div>
          </div>
          <div className="hidden space-y-5 lg:col-span-4 lg:block">
            <Skeleton className="h-[324px] w-full rounded-card" />
            <Skeleton className="h-40 w-full rounded-card" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "list") {
    // Mirrors the auto-pay schedules page.
    return (
      <div
        className="mx-auto max-w-5xl px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9"
        aria-busy="true"
        aria-label="Loading"
      >
        <span className="sr-only">Loading page</span>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:mb-5">
          <div className="w-full max-w-md space-y-2 py-0.5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <Skeleton className="h-11 w-full shrink-0 rounded-control sm:w-40" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
          <div className="surface p-5">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-control" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-7 w-12 rounded-full" />
            </div>
            <Skeleton className="mt-5 h-4 w-44" />
            <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
              <div className="space-y-2">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-32" />
              </div>
              <Skeleton className="h-11 w-11 rounded-control" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === "analytics") {
    return (
      <div className="mx-auto max-w-[1320px] px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9 space-y-4 lg:space-y-5" aria-busy="true" aria-label="Loading analytics">
        <span className="sr-only">Loading analytics</span>
        <Skeleton className="h-4 w-72 max-w-full" />
        <div className="grid grid-cols-2 gap-3 lg:gap-5 xl:grid-cols-4">
          <div className="forest-card col-span-2 p-5 lg:col-span-1">
            <Skeleton className="h-3 w-28 bg-white/15" />
            <Skeleton className="mt-3 h-8 w-40 bg-white/15" />
            <Skeleton className="mt-3 h-3 w-20 bg-white/15" />
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn("surface p-4 lg:p-5", i === 2 && "col-span-2 lg:col-span-1")}>
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-3 h-7 w-20" />
              <Skeleton className="mt-3 h-3 w-28" />
            </div>
          ))}
        </div>
        <div className="grid items-start gap-4 lg:gap-5 xl:grid-cols-12">
          <div className="space-y-4 lg:space-y-5 xl:col-span-8">
            <SkeletonChart className="h-80" />
            <div className="grid gap-4 sm:grid-cols-2 lg:gap-5">
              <SkeletonChart />
              <SkeletonChart />
            </div>
          </div>
          <div className="space-y-4 lg:space-y-5 xl:col-span-4">
            <SkeletonList rows={3} />
            <SkeletonChart />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "admin") {
    return (
      <div
        className="space-y-4 lg:space-y-5"
        aria-busy="true"
        aria-label="Loading control room"
      >
        <span className="sr-only">Loading control room</span>
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-9 w-36 rounded-xl" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-20 rounded-xl" />
            <Skeleton className="h-8 w-24 rounded-xl" />
          </div>
        </div>

        {/* Mobile compact 2x2 KPI bento */}
        <div className="space-y-3 lg:hidden">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[20px] bg-line p-3.5">
              <Skeleton className="h-2.5 w-20 bg-line" />
              <Skeleton className="mt-2.5 h-6 w-24 bg-line" />
              <Skeleton className="mt-2 h-2.5 w-16 bg-line" />
            </div>
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="app-card p-3.5">
                <Skeleton className="h-2.5 w-16" />
                <Skeleton className="mt-2.5 h-6 w-24" />
                <Skeleton className="mt-2 h-2.5 w-20" />
              </div>
            ))}
          </div>
          <div className="app-card space-y-3 p-3.5">
            <Skeleton className="h-2 w-full rounded-full" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 rounded-[11px]" />
              ))}
            </div>
          </div>
          <SkeletonChart className="h-64" />
          <div className="app-card space-y-3 p-4">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
          <SkeletonList rows={5} />
        </div>

        {/* Desktop 5/7 compact executive grid + chart & rails + ledger */}
        <div className="hidden space-y-5 lg:block">
          <div className="grid grid-cols-12 gap-4">
            <div className="col-span-5 rounded-card bg-line p-5">
              <Skeleton className="h-2.5 w-32 bg-line" />
              <Skeleton className="mt-3 h-9 w-44 bg-line" />
              <Skeleton className="mt-4 h-2 w-full rounded-full bg-line" />
              <div className="mt-5 flex justify-between border-t border-ink/10 pt-3">
                <Skeleton className="h-3 w-28 bg-line" />
                <Skeleton className="h-3 w-24 bg-line" />
              </div>
            </div>
            <div className="col-span-7 grid grid-cols-2 gap-4">
              <div className="app-card p-5">
                <Skeleton className="h-2.5 w-28" />
                <Skeleton className="mt-3 h-7 w-32" />
                <Skeleton className="mt-2 h-3 w-40" />
              </div>
              <div className="app-card p-5">
                <Skeleton className="h-2.5 w-24" />
                <Skeleton className="mt-3 h-7 w-32" />
                <Skeleton className="mt-2 h-3 w-36" />
              </div>
              <div className="app-card col-span-2 flex items-center justify-between p-5">
                <div className="space-y-2">
                  <Skeleton className="h-2.5 w-28" />
                  <Skeleton className="h-7 w-36" />
                </div>
                <Skeleton className="h-6 w-40 rounded-full" />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-12 gap-4">
            <SkeletonChart className="col-span-7 h-72 xl:col-span-8" />
            <div className="app-card col-span-5 space-y-3 p-5 xl:col-span-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          </div>
          <SkeletonTable rows={6} cols={8} />
        </div>
      </div>
    );
  }

  if (variant === "adminAnalytics") {
    return (
      <div
        className="space-y-4 lg:space-y-5"
        aria-busy="true"
        aria-label="Loading analytics"
      >
        <span className="sr-only">Loading analytics</span>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <Skeleton className="h-4 w-72 max-w-full" />
          <Skeleton className="h-10 w-44 rounded-xl" />
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4">
          <div className="rounded-[20px] bg-line p-4 sm:p-5">
            <Skeleton className="h-2.5 w-24 bg-line" />
            <Skeleton className="mt-3 h-7 w-28 bg-line" />
            <Skeleton className="mt-3 h-2.5 w-20 bg-line" />
          </div>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="surface p-4 sm:p-5">
              <Skeleton className="h-2.5 w-24" />
              <Skeleton className="mt-3 h-7 w-28" />
              <Skeleton className="mt-3 h-2.5 w-20" />
            </div>
          ))}
        </div>
        <div className="surface p-4 sm:p-5">
          <Skeleton className="h-3 w-52" />
          <Skeleton className="mt-3 h-3 w-full rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="surface p-3.5">
              <Skeleton className="h-2.5 w-20" />
              <Skeleton className="mt-2 h-6 w-16" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <SkeletonChart className="h-64 lg:col-span-8" />
          <div className="surface space-y-3 p-5 lg:col-span-4">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="mx-auto h-36 w-36 rounded-full" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "adminCards") {
    return (
      <div
        className="space-y-4 lg:space-y-5"
        aria-busy="true"
        aria-label="Loading workspace"
      >
        <span className="sr-only">Loading workspace</span>
        <Skeleton className="h-11 w-72 max-w-full rounded-[15px]" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="surface space-y-3 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-3 w-36" />
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-2 h-9 w-full rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "adminSplit") {
    return (
      <div
        className="space-y-4 lg:space-y-5"
        aria-busy="true"
        aria-label="Loading operations workspace"
      >
        <span className="sr-only">Loading operations workspace</span>
        <Skeleton className="h-11 w-64 max-w-full rounded-[15px]" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-5">
          <div className="surface space-y-3 p-4 sm:p-5 lg:col-span-5 xl:col-span-4">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl bg-brand/15" />
          </div>
          <div className="space-y-2.5 lg:col-span-7 xl:col-span-8">
            <SkeletonList rows={4} />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "adminForm") {
    return (
      <div
        className="space-y-4 lg:space-y-5"
        aria-busy="true"
        aria-label="Loading settings"
      >
        <span className="sr-only">Loading settings</span>
        <Skeleton className="h-11 w-64 max-w-full rounded-[15px]" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <div className="surface max-w-4xl p-4 sm:p-5 lg:p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <Skeleton className="h-2.5 w-32" />
                <Skeleton className="h-10 w-full rounded-xl" />
              </div>
            ))}
          </div>
          <div className="mt-5 flex justify-end border-t border-line/70 pt-3">
            <Skeleton className="h-10 w-full rounded-xl bg-brand/15 sm:w-36" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "adminOrderDetail") {
    return (
      <div
        className="space-y-4 lg:space-y-5"
        aria-busy="true"
        aria-label="Loading order audit"
      >
        <span className="sr-only">Loading order audit</span>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Skeleton className="h-4 w-36" />
          <div className="flex gap-2">
            <Skeleton className="h-9 w-32 rounded-xl" />
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
        </div>
        <div>
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="mt-1.5 h-7 w-56" />
          <Skeleton className="mt-1.5 h-3.5 w-44" />
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "surface space-y-2 p-4 lg:p-5",
                i === 2 && "col-span-2 sm:col-span-1"
              )}
            >
              <Skeleton className="h-2.5 w-24" />
              <Skeleton className="h-7 w-28" />
              <Skeleton className="h-3 w-20" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="surface grid grid-cols-2 gap-4 p-5 lg:col-span-8 lg:grid-cols-3">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <Skeleton className="h-2.5 w-20" />
                <Skeleton className="h-3.5 w-28" />
              </div>
            ))}
          </div>
          <div className="surface space-y-3 p-5 lg:col-span-4">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-8 w-full rounded-lg" />
            <Skeleton className="h-8 w-full rounded-lg" />
            <Skeleton className="h-8 w-full rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === "adminTable") {
    return (
      <div
        className="space-y-4 lg:space-y-5"
        aria-busy="true"
        aria-label="Loading operations module"
      >
        <span className="sr-only">Loading operations module</span>
        <Skeleton className="h-11 w-64 max-w-full rounded-[15px]" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-full rounded-xl sm:max-w-sm" />
          <Skeleton className="h-10 w-28 rounded-xl" />
          <Skeleton className="h-10 w-28 rounded-xl" />
        </div>
        <div className="lg:hidden">
          <SkeletonList rows={6} />
        </div>
        <div className="hidden lg:block">
          <SkeletonTable rows={8} cols={6} />
        </div>
      </div>
    );
  }

  // dashboard: mirrors DashboardMobile and DashboardDesktop
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <span className="sr-only">Loading dashboard</span>

      <div className="min-h-screen space-y-3 bg-canvas px-4 pb-6 pt-3.5 sm:px-5 lg:hidden">
        <div className="flex items-center gap-3 pb-1">
          <Skeleton className="h-11 w-11 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-4 w-32" />
          </div>
          <Skeleton className="h-11 w-11 rounded-full" />
          <Skeleton className="h-11 w-11 rounded-full" />
        </div>
        <div className="bezel">
          <Skeleton className="h-[266px] rounded-bezel-inner" />
        </div>
        <div className="surface grid h-[190px] grid-cols-4 gap-y-4 px-2 py-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <Skeleton className="h-12 w-12 rounded-control" />
              <Skeleton className="h-2.5 w-12" />
            </div>
          ))}
        </div>
        <div>
          <Skeleton className="mb-2.5 h-[23px] w-24" />
          <div className="-mx-4 flex gap-3 overflow-hidden px-4 pb-1">
            <div className="surface h-[166px] w-48 shrink-0" />
            <div className="surface h-[166px] w-48 shrink-0" />
          </div>
        </div>
        <div className="surface h-[264px] p-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-3 h-8 w-36" />
          <Skeleton className="mt-4 h-2 w-full rounded-full" />
          <Skeleton className="mt-6 h-24 w-full" />
        </div>
        <div className="surface h-[319px] p-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-5 h-12 w-full" />
          <Skeleton className="mt-4 h-12 w-full" />
          <Skeleton className="mt-4 h-12 w-full" />
        </div>
      </div>

      <div className="mx-auto hidden max-w-[1320px] grid-cols-1 items-start gap-5 px-7 py-6 lg:grid xl:grid-cols-12 xl:px-9">
        <div className="space-y-5 xl:col-span-8">
          <div className="bezel">
            <Skeleton className="h-[261px] rounded-bezel-inner" />
          </div>
          <div className="grid grid-cols-6 gap-3 xl:gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="surface flex h-[104px] flex-col items-center gap-2.5 py-4">
                <Skeleton className="h-10 w-10 rounded-control" />
                <Skeleton className="h-3 w-14" />
              </div>
            ))}
          </div>
          <div className="surface h-[631px] overflow-hidden">
            <div className="px-6 pb-3 pt-5">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="mt-3 h-10 w-80 rounded-control" />
            </div>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex h-16 items-center gap-3 border-t border-line px-6">
                <Skeleton className="h-10 w-10 rounded-control" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-2.5 w-24" />
                </div>
                <Skeleton className="h-3.5 w-16" />
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 items-start gap-5 xl:col-span-4 xl:block xl:space-y-5">
          <div className="surface h-[423px] space-y-4 p-6">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-10 w-full rounded-control" />
            <Skeleton className="h-14 w-full rounded-control" />
            <Skeleton className="h-12 w-full rounded-control" />
            <Skeleton className="h-16 w-full rounded-control" />
            <Skeleton className="h-12 w-full rounded-control" />
          </div>
          <div className="surface flex h-[74px] items-center gap-3 px-5">
            <Skeleton className="h-10 w-10 rounded-control" />
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="surface h-[272px] p-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="mt-3 h-8 w-32" />
            <Skeleton className="mt-4 h-2 w-full rounded-full" />
            <Skeleton className="mt-6 h-24 w-full" />
          </div>
          <div className="surface h-[271px]" />
        </div>
      </div>
    </div>
  );
}

export function LoadFailure({
  title = "Couldn’t load this page",
  message = "Check your connection and try again.",
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div className="px-3.5 py-4 lg:p-6" role="alert">
      <div className="surface p-5 lg:max-w-xl">
        <span className="icon-tile bg-danger-soft text-danger">
          <Icon name="alert" />
        </span>
        <h1 className="mt-3 text-base font-semibold text-ink">{title}</h1>
        <p className="mt-1 text-[13px] leading-relaxed text-ink/65">{message}</p>
        <Button onClick={onRetry} className="mt-4">
          Try again
        </Button>
      </div>
    </div>
  );
}
