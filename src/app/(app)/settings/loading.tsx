import { Skeleton, SkeletonCard } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div
      className="space-y-3 px-3.5 pb-7 pt-4 lg:space-y-5 lg:px-8 lg:py-8 xl:px-10"
      aria-busy="true"
      aria-label="Loading profile"
    >
      <span className="sr-only">Loading profile</span>
      <div className="flex items-end justify-between gap-4">
        <div>
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="mt-1.5 h-8 w-36" />
        </div>
        <Skeleton className="h-7 w-24 rounded-full lg:h-10 lg:w-36 lg:rounded-xl" />
      </div>
      <div className="rounded-[22px] bg-green-deep/15 p-4 lg:p-6">
        <div className="flex items-center gap-3.5">
          <Skeleton className="h-12 w-12 shrink-0 rounded-2xl bg-amber/30 lg:h-14 lg:w-14" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40 bg-green-deep/20" />
            <Skeleton className="h-3 w-56 bg-green-deep/15" />
          </div>
        </div>
      </div>
      <div className="-mx-3.5 flex gap-2 overflow-hidden px-3.5 lg:mx-0 lg:grid lg:grid-cols-5 lg:px-0">
        {Array.from({ length: 5 }).map((_, index) => (
          <SkeletonCard
            key={index}
            className="h-[64px] w-[124px] shrink-0 lg:h-auto lg:w-auto"
          />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2 lg:gap-5">
        <Skeleton className="h-64 rounded-[20px] lg:h-72" />
        <Skeleton className="hidden h-72 rounded-[20px] lg:block" />
      </div>
    </div>
  );
}
