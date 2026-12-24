import { PageShell } from "@/components/motion/PageChrome";
import { Skeleton } from "@/components/ui/Skeleton";

/** Mirrors the Auto-pay page: the calendar tile beside the schedules. */
export function SchedulesSkeleton() {
  return (
    <PageShell>
      <div aria-busy="true" aria-label="Loading schedules" className="bento lg:grid-cols-12 lg:items-start">
        <span className="sr-only">Loading schedules</span>
        <div className="surface p-5 lg:col-span-5 xl:col-span-4">
          <Skeleton className="h-7 w-44" />
          <div className="mt-4 grid grid-cols-7 gap-1.5">
            {Array.from({ length: 35 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square rounded-[10px]" />
            ))}
          </div>
          <Skeleton className="mt-4 h-10 w-full" />
        </div>
        <div className="surface space-y-4 p-5 lg:col-span-7 xl:col-span-8">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex h-[72px] items-center justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="h-7 w-12" />
            </div>
          ))}
        </div>
      </div>
    </PageShell>
  );
}
