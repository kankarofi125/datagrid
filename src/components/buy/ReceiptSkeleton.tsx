import { Skeleton } from "@/components/ui/Skeleton";

/** The receipt page: forest top, details, then the status and actions beside them. */
export function ReceiptSkeleton() {
  return (
    <div
      className="mx-auto max-w-[30rem] px-3 pb-3 pt-1 lg:max-w-[1100px] lg:px-gutter lg:pb-gutter lg:pt-0"
      aria-busy="true"
      aria-label="Loading receipt"
    >
      <span className="sr-only">Loading receipt</span>
      <div className="bento grid-cols-1 items-start lg:grid-cols-12">
        <div className="min-w-0 space-y-gutter lg:col-span-7">
          <div className="forest-card p-5 sm:p-6">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="mt-7 h-7 w-56" />
            <Skeleton className="mt-4 h-14 w-48" />
            <Skeleton className="mt-6 h-5 w-64 max-w-full" />
          </div>
          <div className="surface px-5 py-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="flex justify-between gap-4 border-b border-line py-3.5 last:border-0">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-32" />
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0 space-y-gutter lg:col-span-5">
          <div className="surface space-y-4 p-5">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="surface space-y-2 p-4">
            <Skeleton className="h-13 w-full rounded-control" />
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-11 rounded-control" />
              <Skeleton className="h-11 rounded-control" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
