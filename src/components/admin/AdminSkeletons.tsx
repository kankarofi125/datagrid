import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

/* Loading placeholders that mirror the overview and analytics layouts. */

function Panel({ className, body }: { className?: string; body: string }) {
  return (
    <div className={cn("surface min-w-0 p-4 lg:px-5", className)}>
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-2 h-3 w-48 max-w-full" />
      <Skeleton className={cn("mt-4 w-full rounded-control", body)} />
    </div>
  );
}

function Tile({ className, big = false }: { className?: string; big?: boolean }) {
  return (
    <div className={cn("surface min-w-0 p-4", className)}>
      <Skeleton className="h-4 w-24" />
      <Skeleton className={cn("mt-3 max-w-full", big ? "h-16 w-20" : "h-8 w-28")} />
      <Skeleton className="mt-3 h-3 w-32 max-w-full" />
    </div>
  );
}

export function AdminOverviewSkeleton() {
  return (
    <div className="space-y-gutter" aria-busy="true" aria-label="Loading overview">
      <span className="sr-only">Loading overview</span>
      <div className="bento grid-cols-2 xl:grid-cols-12">
        <div className="forest-card col-span-2 min-h-60 p-5 xl:col-span-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-4 h-16 w-24" />
          <Skeleton className="mt-3 h-4 w-44" />
          <Skeleton className="mt-8 h-11 w-48 rounded-control" />
        </div>
        <Tile big className="col-span-2 sm:col-span-1 xl:col-span-3" />
        <Panel className="col-span-2 sm:col-span-1 xl:col-span-4" body="h-32" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Skeleton className="h-12 w-60 rounded-control lg:h-11" />
        <Skeleton className="h-11 w-44 rounded-control" />
      </div>
      <div className="bento grid-cols-2 xl:grid-cols-12">
        <Tile className="col-span-2 xl:col-span-3" />
        <Tile className="col-span-2 sm:col-span-1 xl:col-span-3" />
        <Tile className="xl:col-span-3" />
        <Tile className="xl:col-span-3" />
      </div>
      <Skeleton className="h-36 w-full rounded-card sm:h-28 lg:h-16" />
      <div className="bento xl:grid-cols-12">
        <Panel className="xl:col-span-8" body="h-72" />
        <Panel className="xl:col-span-4" body="h-72" />
      </div>
      <Panel body="h-80" />
    </div>
  );
}

export function AdminAnalyticsSkeleton() {
  return (
    <div className="space-y-gutter" aria-busy="true" aria-label="Loading analytics">
      <span className="sr-only">Loading analytics</span>
      <div className="flex justify-end">
        <Skeleton className="h-12 w-60 max-w-full rounded-control lg:h-11" />
      </div>
      <div className="bento grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Tile key={i} />
        ))}
      </div>
      <div className="bento xl:grid-cols-12">
        <Panel className="xl:col-span-8" body="h-64" />
        <Panel className="xl:col-span-4" body="h-64" />
      </div>
      <div className="bento xl:grid-cols-12">
        <Panel className="xl:col-span-8" body="h-28" />
        <Panel className="xl:col-span-4" body="h-28" />
      </div>
      <div className="bento xl:grid-cols-2">
        <Panel body="h-56" />
        <Panel body="h-56" />
      </div>
      <Panel body="h-80" />
    </div>
  );
}

export function AdminOrderSkeleton() {
  return (
    <div className="space-y-gutter" aria-busy="true" aria-label="Loading order">
      <span className="sr-only">Loading order</span>
      <Skeleton className="h-11 w-full max-w-xl rounded-control" />
      <Skeleton className="h-16 w-full rounded-card" />
      <div className="bento lg:grid-cols-12">
        <div className="space-y-gutter lg:col-span-8">
          <Skeleton className="h-36 w-full rounded-card" />
          <Skeleton className="h-56 w-full rounded-card" />
          <Skeleton className="h-28 w-full rounded-card" />
        </div>
        <div className="space-y-gutter lg:col-span-4">
          <Skeleton className="h-64 w-full rounded-card" />
        </div>
      </div>
    </div>
  );
}
