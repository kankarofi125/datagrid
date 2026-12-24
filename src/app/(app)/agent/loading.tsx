import { Skeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div
      className="mx-auto grid max-w-5xl items-start gap-4 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-5 lg:px-7 lg:py-6"
      aria-busy="true"
      aria-label="Loading agent and API"
    >
      <span className="sr-only">Loading agent and API</span>
      <div className="forest-card p-6 lg:p-8">
        <Skeleton className="h-6 w-28 rounded-full bg-white/10" />
        <Skeleton className="mt-4 h-8 w-4/5 bg-white/15" />
        <div className="mt-3 space-y-2">
          <Skeleton className="h-4 w-full max-w-md bg-white/10" />
          <Skeleton className="h-4 w-full max-w-md bg-white/10" />
          <Skeleton className="h-4 w-1/2 bg-white/10 lg:hidden" />
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Skeleton className="h-11 rounded-control bg-white/20 sm:w-36" />
          <Skeleton className="h-11 rounded-control bg-white/10 sm:w-28" />
        </div>
      </div>
      <div className="surface min-h-[272px] space-y-4 p-5 lg:min-h-[253px]">
        <Skeleton className="h-5 w-36" />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-control" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
