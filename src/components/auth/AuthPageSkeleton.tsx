import { Skeleton } from "@/components/ui/Skeleton";

/**
 * Instant route placeholder for login/signup.
 * Mirrors the full-bleed lg:grid-cols-12 AuthShell layout so navigation never flashes.
 */
export function AuthPageSkeleton({
  /** When true, renders under TopUtilityStrip + Suspense inside the page. */
  compact = false,
}: {
  compact?: boolean;
} = {}) {
  const heightClass = compact
    ? "min-h-[calc(100dvh-2.75rem)]"
    : "min-h-screen";

  return (
    <div
      className={`${heightClass} bg-grid-paper`}
      aria-busy="true"
      aria-label="Loading sign in"
    >
      <span className="sr-only">Loading authentication</span>

      {/* Mobile */}
      <div className="mx-auto w-full max-w-lg px-4 pb-8 pt-4 sm:px-5 lg:hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-9 rounded-xl bg-green-deep/20" />
            <Skeleton className="h-5 w-20" />
          </div>
          <Skeleton className="h-10 w-20 rounded-xl" />
        </div>
        <Skeleton className="mt-6 h-2.5 w-28 bg-green/20" />
        <Skeleton className="mt-2.5 h-9 w-[68%] rounded-lg" />
        <Skeleton className="mt-2.5 h-4 w-full max-w-xs" />
        <Skeleton className="mt-4 h-14 w-full rounded-2xl" />
        <div className="mt-4 space-y-4 rounded-[22px] border border-line bg-white p-4 shadow-[0_18px_48px_-28px_rgba(14,33,26,0.2)] sm:p-5">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl bg-green/20" />
        </div>
      </div>

      {/* Desktop — full-bleed 5/7 split matching AuthShell */}
      <div className={`hidden w-full lg:grid lg:grid-cols-12 ${heightClass}`}>
        <div className="wallet-card flex flex-col justify-between p-12 lg:col-span-5 xl:p-16">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-xl bg-white/12" />
            <div>
              <Skeleton className="h-4 w-24 bg-white/15" />
              <Skeleton className="mt-1.5 h-2.5 w-20 bg-amber/25" />
            </div>
          </div>
          <div className="my-auto max-w-md space-y-4 py-10">
            <Skeleton className="h-6 w-32 rounded-full bg-amber/20" />
            <Skeleton className="h-14 w-4/5 rounded-xl bg-white/12" />
            <Skeleton className="h-14 w-3/5 rounded-xl bg-white/12" />
            <Skeleton className="h-4 w-full max-w-sm bg-white/10" />
            <div className="space-y-2.5 pt-3">
              <Skeleton className="h-4 w-64 bg-white/10" />
              <Skeleton className="h-4 w-56 bg-white/10" />
              <Skeleton className="h-4 w-60 bg-white/10" />
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-white/10 pt-4">
            <Skeleton className="h-2.5 w-28 bg-white/10" />
            <Skeleton className="h-2.5 w-24 bg-white/10" />
          </div>
        </div>

        <div className="flex flex-col justify-between bg-[linear-gradient(180deg,#f9f7f2_0%,#f1ede3_100%)] px-10 py-8 lg:col-span-7 xl:px-16">
          <div className="flex justify-end">
            <Skeleton className="h-9 w-36 rounded-xl" />
          </div>
          <div className="mx-auto my-auto w-full max-w-[430px] py-6">
            <Skeleton className="h-2.5 w-28 bg-green/20" />
            <Skeleton className="mt-2.5 h-10 w-[68%] rounded-lg" />
            <Skeleton className="mt-2.5 h-4 w-full" />
            <Skeleton className="mt-6 h-14 w-full rounded-2xl" />
            <div className="mt-5 space-y-4 rounded-[24px] border border-line bg-white p-6 shadow-[0_26px_64px_-36px_rgba(14,33,26,0.25)] sm:p-7">
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl bg-green/20" />
            </div>
          </div>
          <div className="h-4" aria-hidden />
        </div>
      </div>
    </div>
  );
}
