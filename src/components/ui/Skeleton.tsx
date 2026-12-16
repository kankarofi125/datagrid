import { cn } from "@/lib/cn";

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "skeleton-shimmer rounded-md bg-ink/[0.075]",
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
        "rounded-2xl border border-line bg-white p-3.5",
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
          className="rounded-2xl border border-line bg-white p-3.5 lg:p-4"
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
    <div className="overflow-hidden rounded-[18px] border border-line bg-white">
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
    <div className="overflow-hidden rounded-[18px] border border-line bg-white">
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
        "rounded-2xl border border-line bg-white p-4",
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

function FormSkeletonBody() {
  return (
    <>
      {/* Mobile checkout form */}
      <div className="space-y-4 px-3.5 pb-6 pt-4 sm:px-5 lg:hidden">
        <div>
          <Skeleton className="h-2.5 w-20" />
          <Skeleton className="mt-1.5 h-7 w-36" />
        </div>
        <div className="space-y-4 rounded-[18px] border border-line bg-white p-4 sm:p-5">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index}>
              <Skeleton className="mb-1.5 h-2.5 w-24" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          ))}
          <Skeleton className="h-12 w-full rounded-xl bg-green/15" />
        </div>
      </div>

      {/* Desktop 2-column checkout desk */}
      <div className="hidden px-8 py-8 lg:block xl:px-10">
        <Skeleton className="h-2.5 w-28" />
        <Skeleton className="mt-2 h-9 w-48" />
        <Skeleton className="mt-2 h-3.5 w-80" />
        <div className="mt-6 grid max-w-6xl items-start gap-8 xl:grid-cols-12">
          <div className="space-y-4 rounded-[22px] border border-line bg-white p-6 xl:col-span-7 xl:p-8">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index}>
                <Skeleton className="mb-1.5 h-2.5 w-24" />
                <Skeleton className="h-12 w-full rounded-xl" />
              </div>
            ))}
            <Skeleton className="h-12 w-full rounded-xl bg-green/15" />
          </div>
          <div className="rounded-[24px] bg-green-deep/15 p-6 xl:col-span-5">
            <Skeleton className="h-2.5 w-28 bg-green-deep/20" />
            <Skeleton className="mt-4 h-10 w-40 bg-green-deep/20" />
            <Skeleton className="mt-3 h-3.5 w-48 bg-green-deep/15" />
            <div className="mt-5 space-y-2.5 border-y border-ink/10 py-4">
              <Skeleton className="h-3 w-full bg-green-deep/15" />
              <Skeleton className="h-3 w-5/6 bg-green-deep/15" />
            </div>
            <Skeleton className="mt-5 h-12 w-full rounded-xl bg-green-deep/15" />
          </div>
        </div>
      </div>
    </>
  );
}

export type SkeletonPageVariant =
  | "dashboard"
  | "wallet"
  | "service"
  | "form"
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
  | "adminOrderDetail"
  | "marketing";

export function SkeletonPage({
  variant = "dashboard",
}: {
  variant?: SkeletonPageVariant;
}) {
  if (variant === "wallet") {
    return (
      <div aria-busy="true" aria-label="Loading wallet">
        <span className="sr-only">Loading wallet</span>
        {/* Mobile wallet */}
        <div className="space-y-4 px-3.5 pb-6 pt-4 sm:px-5 lg:hidden">
          <div>
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="mt-1.5 h-7 w-28" />
          </div>
          <div className="rounded-[18px] bg-green-deep/15 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Skeleton className="h-2.5 w-24 bg-green-deep/20" />
                <Skeleton className="mt-2 h-7 w-36 bg-green-deep/25" />
              </div>
              <Skeleton className="h-9 w-9 rounded-lg bg-green-deep/20" />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Skeleton className="h-9 rounded-xl bg-amber/30" />
              <Skeleton className="h-9 rounded-xl bg-green-deep/20" />
            </div>
          </div>
          <div className="rounded-[18px] border border-line bg-white p-4">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="mt-3 h-7 w-40" />
            <Skeleton className="mt-2 h-3 w-56" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-44 rounded-xl" />
          </div>
          <SkeletonList rows={5} />
        </div>

        {/* Desktop wallet */}
        <div className="hidden px-7 py-6 lg:block xl:px-9">
          <Skeleton className="h-2.5 w-20" />
          <Skeleton className="mt-2 h-8 w-44" />
          <Skeleton className="mt-2 h-3.5 w-72" />
          <div className="mt-6 grid items-start gap-6 xl:grid-cols-12">
            <div className="space-y-4 xl:col-span-5">
              <div className="rounded-[24px] bg-green-deep/15 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Skeleton className="h-2.5 w-24 bg-green-deep/20" />
                    <Skeleton className="mt-2 h-8 w-40 bg-green-deep/25" />
                  </div>
                  <Skeleton className="h-9 w-9 rounded-lg bg-green-deep/20" />
                </div>
                <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-ink/10 pt-3">
                  <Skeleton className="h-9 rounded-lg bg-amber/30" />
                  <Skeleton className="h-9 rounded-lg bg-green-deep/20" />
                </div>
              </div>
              <div className="rounded-[18px] border border-line bg-white p-5">
                <Skeleton className="h-2.5 w-24" />
                <Skeleton className="mt-3 h-7 w-40" />
                <Skeleton className="mt-2 h-3 w-52" />
              </div>
            </div>
            <div className="space-y-3 xl:col-span-7">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-9 w-48 rounded-xl" />
              </div>
              <SkeletonList rows={6} />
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
        <div className="border-b border-line bg-white/75 px-3.5 py-2.5 lg:px-8 lg:py-5 xl:px-10">
          <div className="mb-4 hidden items-end justify-between lg:flex">
            <div>
              <Skeleton className="h-2.5 w-28" />
              <Skeleton className="mt-2 h-7 w-32" />
            </div>
            <Skeleton className="h-3.5 w-60" />
          </div>
          <div className="flex gap-2 overflow-hidden lg:grid lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton
                key={i}
                className={cn(
                  "h-11 w-28 shrink-0 rounded-xl lg:h-[58px] lg:w-auto",
                  i === 0 && "bg-green-deep/20"
                )}
              />
            ))}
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

  if (variant === "history") {
    return (
      <div
        className="space-y-4 px-3.5 py-4 sm:px-5 lg:px-8 lg:py-8 xl:px-10"
        aria-busy="true"
        aria-label="Loading history"
      >
        <span className="sr-only">Loading history</span>
        <div>
          <Skeleton className="h-2.5 w-20" />
          <Skeleton className="mt-1.5 h-8 w-40" />
        </div>
        <div className="space-y-2.5">
          <Skeleton className="h-11 w-full rounded-xl" />
          <div className="flex gap-1.5 overflow-hidden">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton
                key={i}
                className={cn(
                  "h-8 w-20 shrink-0 rounded-full",
                  i === 0 && "bg-green-deep/20"
                )}
              />
            ))}
          </div>
        </div>
        <div className="lg:hidden">
          <SkeletonList rows={6} />
        </div>
        <div className="hidden lg:block">
          <SkeletonTable rows={8} cols={5} />
        </div>
      </div>
    );
  }

  if (variant === "receipt") {
    return (
      <div
        className="mx-auto max-w-lg px-3.5 py-6 sm:px-5 lg:py-10"
        aria-busy="true"
        aria-label="Loading receipt"
      >
        <span className="sr-only">Loading receipt</span>
        <div className="overflow-hidden rounded-[22px] border border-line bg-white">
          <div className="bg-green-deep/15 p-5">
            <Skeleton className="h-2.5 w-24 bg-green-deep/20" />
            <Skeleton className="mt-3 h-9 w-40 bg-green-deep/25" />
            <Skeleton className="mt-2 h-3 w-48 bg-green-deep/15" />
          </div>
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex justify-between gap-4 border-b border-line pb-2.5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-32" />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <Skeleton className="h-11 rounded-xl" />
              <Skeleton className="h-11 rounded-xl bg-green/15" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === "referrals") {
    return (
      <div
        className="space-y-4 px-3.5 py-4 sm:px-5 lg:px-8 lg:py-8 xl:px-10"
        aria-busy="true"
        aria-label="Loading referrals"
      >
        <span className="sr-only">Loading referrals</span>
        <div>
          <Skeleton className="h-2.5 w-20" />
          <Skeleton className="mt-1.5 h-8 w-40" />
        </div>
        <div className="rounded-[22px] bg-green-deep/15 p-5 lg:p-7">
          <Skeleton className="h-2.5 w-28 bg-green-deep/20" />
          <Skeleton className="mt-3 h-10 w-44 bg-green-deep/25" />
          <Skeleton className="mt-3 h-9 w-full rounded-xl bg-green-deep/15" />
          <div className="mt-4 flex gap-2.5">
            <Skeleton className="h-11 w-32 rounded-xl bg-amber/30" />
            <Skeleton className="h-11 w-32 rounded-xl bg-green-deep/20" />
          </div>
        </div>
        <SkeletonKpiGrid count={4} />
        <SkeletonList rows={4} />
      </div>
    );
  }

  if (variant === "list") {
    return (
      <div
        className="space-y-4 px-3.5 py-4 sm:px-5 lg:px-8 lg:py-8 xl:px-10"
        aria-busy="true"
        aria-label="Loading"
      >
        <span className="sr-only">Loading page</span>
        <div className="flex items-end justify-between gap-4">
          <div>
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="mt-1.5 h-8 w-40" />
          </div>
          <Skeleton className="h-10 w-28 rounded-xl" />
        </div>
        <SkeletonList rows={6} />
      </div>
    );
  }

  if (variant === "analytics") {
    return (
      <div
        className="space-y-4 px-3.5 py-4 sm:px-5 lg:px-8 lg:py-8 xl:px-10"
        aria-busy="true"
        aria-label="Loading analytics"
      >
        <span className="sr-only">Loading analytics</span>
        <div>
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="mt-1.5 h-8 w-44" />
        </div>
        <Skeleton className="h-32 w-full rounded-[22px] bg-green-deep/15" />
        <SkeletonKpiGrid count={4} />
        <div className="grid gap-4 lg:grid-cols-2">
          <SkeletonChart />
          <SkeletonChart />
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
            <div className="rounded-[20px] bg-green-deep/15 p-3.5">
              <Skeleton className="h-2.5 w-20 bg-green-deep/20" />
              <Skeleton className="mt-2.5 h-6 w-24 bg-green-deep/25" />
              <Skeleton className="mt-2 h-2.5 w-16 bg-green-deep/18" />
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
            <div className="col-span-5 rounded-[22px] bg-green-deep/15 p-5">
              <Skeleton className="h-2.5 w-32 bg-green-deep/20" />
              <Skeleton className="mt-3 h-9 w-44 bg-green-deep/25" />
              <Skeleton className="mt-4 h-2 w-full rounded-full bg-green-deep/18" />
              <div className="mt-5 flex justify-between border-t border-ink/10 pt-3">
                <Skeleton className="h-3 w-28 bg-green-deep/15" />
                <Skeleton className="h-3 w-24 bg-green-deep/15" />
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
          <div className="rounded-[20px] bg-green-deep/15 p-4 sm:p-5">
            <Skeleton className="h-2.5 w-24 bg-green-deep/20" />
            <Skeleton className="mt-3 h-7 w-28 bg-green-deep/25" />
            <Skeleton className="mt-3 h-2.5 w-20 bg-green-deep/18" />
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
            <Skeleton className="h-10 w-full rounded-xl bg-green/20" />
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
            <Skeleton className="h-10 w-full rounded-xl bg-green/20 sm:w-36" />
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

  if (variant === "marketing") {
    return (
      <div
        className="min-h-screen bg-paper"
        aria-busy="true"
        aria-label="Loading page"
      >
        <span className="sr-only">Loading page</span>
        <div className="flex h-16 items-center justify-between border-b border-line bg-paper px-4 sm:px-6 lg:px-10">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-8 w-8 rounded-lg bg-green-deep/20" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="hidden items-center gap-4 lg:flex">
            <Skeleton className="h-3.5 w-14" />
            <Skeleton className="h-3.5 w-14" />
            <Skeleton className="h-3.5 w-16" />
          </div>
          <Skeleton className="h-9 w-24 rounded-xl bg-green/20" />
        </div>
        <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-10 lg:py-16">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <Skeleton className="h-6 w-40 rounded-full bg-green/15" />
              <Skeleton className="h-12 w-4/5 rounded-xl" />
              <Skeleton className="h-12 w-3/5 rounded-xl" />
              <Skeleton className="h-4 w-full max-w-md" />
              <div className="flex gap-3 pt-2">
                <Skeleton className="h-12 w-36 rounded-xl bg-green/20" />
                <Skeleton className="h-12 w-32 rounded-xl" />
              </div>
            </div>
            <div className="lg:col-span-5">
              <Skeleton className="h-72 w-full rounded-[24px] bg-green-deep/15" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonCard key={i} className="h-32" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // dashboard (matches Option A mobile hero + rising sheet & Desktop v2 7/5 Mercury split)
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <span className="sr-only">Loading dashboard</span>

      {/* Mobile Option A dashboard skeleton */}
      <div className="min-h-screen bg-[#f5f4ef] lg:hidden">
        <div className="app-hero-radiant px-4 pb-9 pt-4 sm:px-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-9 w-9 rounded-full bg-white/15" />
              <Skeleton className="h-9 w-28 rounded-full bg-white/12" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-9 rounded-full bg-white/12" />
              <Skeleton className="h-9 w-9 rounded-full bg-white/12" />
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center">
            <Skeleton className="h-6 w-40 rounded-full bg-white/12" />
            <Skeleton className="mt-3 h-10 w-48 rounded-xl bg-white/18" />
            <Skeleton className="mt-3 h-5 w-36 rounded-full bg-emerald-400/20" />
          </div>

          <div className="mt-6 grid grid-cols-4 gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                <Skeleton className="h-[52px] w-[52px] rounded-full bg-white/15" />
                <Skeleton className="h-2.5 w-12 rounded bg-white/15" />
              </div>
            ))}
          </div>
        </div>

        <div className="-mt-5 space-y-3 rounded-t-[28px] bg-[#f5f4ef] px-4 pb-6 pt-4 sm:px-5">
          <div className="flex gap-2.5 overflow-hidden">
            <Skeleton className="h-[58px] w-[210px] shrink-0 rounded-[16px] bg-white" />
            <Skeleton className="h-[58px] w-[170px] shrink-0 rounded-[16px] bg-white" />
          </div>

          <div className="grid grid-cols-[1.18fr_0.82fr] gap-2.5">
            <div className="app-card p-3.5">
              <Skeleton className="h-2.5 w-16" />
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 rounded-[12px]" />
                ))}
              </div>
            </div>
            <div className="app-card flex flex-col justify-between p-3.5">
              <div>
                <Skeleton className="h-2.5 w-16" />
                <Skeleton className="mt-2 h-6 w-20" />
                <Skeleton className="mt-1.5 h-2.5 w-14" />
              </div>
              <Skeleton className="mt-3 h-8 w-full rounded-lg" />
            </div>
          </div>

          <div className="app-card space-y-3 p-3.5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3 w-12" />
            </div>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-3 w-28" />
                    <Skeleton className="h-2.5 w-32" />
                  </div>
                </div>
                <Skeleton className="h-3.5 w-16" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop v2 dashboard skeleton (7/5 + 7/5 split) */}
      <div className="hidden space-y-5 px-7 py-6 lg:block xl:px-9">
        <div className="grid grid-cols-12 gap-5">
          <div className="col-span-7 rounded-[24px] bg-green-deep/15 p-6 xl:p-7">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3 w-28 bg-green-deep/20" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-36 rounded-full bg-green-deep/15" />
                <Skeleton className="h-6 w-28 rounded-full bg-green-deep/15" />
              </div>
            </div>
            <Skeleton className="mt-6 h-12 w-56 bg-green-deep/25" />
            <Skeleton className="mt-3 h-3 w-64 bg-green-deep/15" />
            <div className="mt-6 flex gap-2.5">
              <Skeleton className="h-[42px] w-32 rounded-[13px] bg-green-deep/25" />
              <Skeleton className="h-[42px] w-32 rounded-[13px] bg-green-deep/18" />
              <Skeleton className="h-[42px] w-36 rounded-[13px] bg-green-deep/18" />
            </div>
          </div>

          <div className="app-card col-span-5 space-y-3.5 p-5 xl:p-6">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-7 w-44 rounded-[11px]" />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-9 rounded-[11px]" />
              ))}
            </div>
            <Skeleton className="h-[42px] w-full rounded-[13px]" />
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-14 rounded-[12px]" />
              ))}
            </div>
            <Skeleton className="h-[44px] w-full rounded-[13px] bg-green/20" />
          </div>
        </div>

        <div className="grid grid-cols-12 items-start gap-5">
          <div className="app-card col-span-7 p-6">
            <div className="mb-4 flex items-center justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-7 w-56 rounded-[11px]" />
            </div>
            <div className="space-y-3.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-32" />
                      <Skeleton className="h-2.5 w-24" />
                    </div>
                  </div>
                  <Skeleton className="h-5 w-20 rounded-full" />
                  <Skeleton className="h-3.5 w-20" />
                </div>
              ))}
            </div>
          </div>

          <div className="col-span-5 space-y-5">
            <div className="app-card space-y-2.5 p-5 xl:p-6">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-16" />
              </div>
              <Skeleton className="h-14 w-full rounded-[14px]" />
              <Skeleton className="h-14 w-full rounded-[14px]" />
            </div>
            <div className="app-card space-y-3 p-5 xl:p-6">
              <div className="flex items-start justify-between">
                <div>
                  <Skeleton className="h-2.5 w-24" />
                  <Skeleton className="mt-2 h-8 w-32" />
                </div>
                <Skeleton className="h-6 w-24 rounded-full" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          </div>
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
      <div className="rounded-2xl border border-danger/15 bg-white p-4 lg:max-w-xl">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-danger/[0.07] text-sm font-bold text-danger">
          !
        </span>
        <h1 className="mt-3 text-base font-semibold text-ink">{title}</h1>
        <p className="mt-1 text-[13px] leading-relaxed text-ink/50">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="pressable mt-4 min-h-11 rounded-xl bg-green px-4 text-sm font-semibold text-white"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
