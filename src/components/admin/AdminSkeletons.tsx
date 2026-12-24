import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

/* Loading placeholders that mirror the overview and analytics layouts. */

function Panel({ className, body }: { className?: string; body: string }) {
  return (
    <div className={cn("surface min-w-0 p-4 lg:p-5", className)}>
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-2 h-3 w-48 max-w-full" />
      <Skeleton className={cn("mt-4 w-full rounded-control", body)} />
    </div>
  );
}

function Tiles() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:gap-4 xl:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={cn("p-4 lg:p-5", i === 0 ? "forest-card" : "surface")}>
          <Skeleton className={cn("h-3 w-20", i === 0 && "bg-white/12")} />
          <Skeleton className={cn("mt-3 h-7 w-28 max-w-full", i === 0 && "bg-white/12")} />
          <Skeleton className={cn("mt-3 h-3 w-24 max-w-full", i === 0 && "bg-white/12")} />
        </div>
      ))}
    </div>
  );
}

export function AdminOverviewSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading overview">
      <span className="sr-only">Loading overview</span>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-12 w-60 rounded-control lg:h-10" />
        <Skeleton className="h-11 w-44 rounded-control lg:h-9 lg:w-56" />
      </div>
      <Tiles />
      <Skeleton className="h-32 w-full rounded-card sm:h-16 lg:h-12" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8" body="h-72" />
        <Panel className="xl:col-span-4" body="h-72" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <Panel className="md:col-span-2 xl:col-span-4" body="h-40" />
        <Panel className="xl:col-span-4" body="h-40" />
        <Panel className="xl:col-span-4" body="h-40" />
      </div>
      <Panel body="h-80" />
    </div>
  );
}

export function AdminAnalyticsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading analytics">
      <span className="sr-only">Loading analytics</span>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Skeleton className="h-4 w-72 max-w-full" />
        <Skeleton className="h-12 w-72 max-w-full rounded-control lg:h-10" />
      </div>
      <Tiles />
      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8" body="h-64" />
        <Panel className="xl:col-span-4" body="h-64" />
      </div>
      <div className="grid gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8" body="h-28" />
        <Panel className="xl:col-span-4" body="h-28" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel body="h-56" />
        <Panel body="h-56" />
      </div>
      <Panel body="h-80" />
    </div>
  );
}
