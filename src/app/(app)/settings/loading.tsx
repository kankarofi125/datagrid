import { Skeleton } from "@/components/ui/Skeleton";

/** Mirrors MobileProfileView and DesktopProfileView. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading profile">
      <span className="sr-only">Loading profile</span>

      <div className="mx-auto max-w-lg space-y-3.5 px-3.5 pb-8 pt-5 lg:hidden">
        <div className="flex flex-col items-center pb-1">
          <Skeleton className="h-20 w-20 rounded-full" />
          <Skeleton className="mt-3 h-7 w-36" />
          <Skeleton className="mt-1 h-4 w-28" />
          <Skeleton className="mt-1 h-4 w-44" />
          <Skeleton className="mt-2.5 h-6 w-32 rounded-full" />
          <Skeleton className="mt-3 h-11 w-28 rounded-control" />
        </div>
        <Skeleton className="h-[200px] rounded-card" />
        <Skeleton className="h-[67px] rounded-card" />
        <div>
          <Skeleton className="mb-2 h-5 w-20" />
          <Skeleton className="h-[194px] rounded-card" />
        </div>
      </div>

      <div className="mx-auto hidden max-w-6xl grid-cols-[300px_minmax(0,1fr)] gap-5 px-7 py-6 lg:grid xl:grid-cols-[320px_minmax(0,1fr)] xl:px-9">
        <div className="space-y-5">
          <div className="surface p-6">
            <Skeleton className="h-16 w-16 rounded-full" />
            <Skeleton className="mt-4 h-7 w-36" />
            <Skeleton className="mt-2 h-4 w-28" />
            <Skeleton className="mt-2 h-4 w-44" />
            <Skeleton className="mt-3 h-6 w-32 rounded-full" />
            <Skeleton className="mt-3 h-10 w-full" />
            <Skeleton className="mt-4 h-6 w-full" />
            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-line pt-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-[60px] rounded-control" />
              ))}
            </div>
            <Skeleton className="mt-3 h-4 w-32" />
          </div>
          <Skeleton className="h-64 rounded-card" />
        </div>
        <div className="space-y-5">
          <Skeleton className="h-[492px] rounded-card" />
          <Skeleton className="h-80 rounded-card" />
        </div>
      </div>
    </div>
  );
}
