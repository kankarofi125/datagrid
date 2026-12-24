import { Skeleton } from "@/components/ui/Skeleton";

/** The price page while it loads: the service tabs, the tools tile, the rows. */
export function PricesSkeleton() {
  return (
    <div className="space-y-gutter" aria-busy="true" aria-label="Loading prices">
      <span className="sr-only">Loading prices</span>
      <Skeleton className="h-12 w-full max-w-2xl rounded-[16px] lg:h-11" />
      <div className="surface space-y-2 p-2.5 lg:p-3">
        <div className="flex items-center gap-3 px-1">
          <Skeleton className="h-11 w-11 rounded-control" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-3 w-28" />
          </div>
        </div>
        <Skeleton className="h-11 w-full max-w-md rounded-control lg:h-[2.375rem]" />
        <Skeleton className="h-11 w-full rounded-control" />
      </div>
      <div className="surface overflow-hidden">
        <Skeleton className="m-4 h-5 w-24" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="grid grid-cols-2 gap-3 border-t border-line px-3.5 py-3.5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_12rem_12rem_5rem] lg:px-5">
            <Skeleton className="col-span-2 h-5 w-32 lg:col-span-1" />
            <Skeleton className="col-span-2 h-5 w-24 lg:col-span-1" />
            <Skeleton className="h-11 rounded-control" />
            <Skeleton className="h-11 rounded-control" />
            <Skeleton className="hidden h-6 w-16 lg:block" />
          </div>
        ))}
      </div>
    </div>
  );
}
