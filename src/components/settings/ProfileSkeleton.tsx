import { PageShell } from "@/components/motion/PageChrome";
import { Skeleton } from "@/components/ui/Skeleton";

/** Mirrors ProfileView. */
export function ProfileSkeleton() {
  const rows = (count: number) => (
    <div className="surface p-5">
      <Skeleton className="h-5 w-32" />
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex h-14 items-center justify-between gap-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-10" />
        </div>
      ))}
    </div>
  );
  return (
    <PageShell>
      <div aria-busy="true" aria-label="Loading profile" className="bento lg:grid-cols-12 lg:items-start">
        <span className="sr-only">Loading profile</span>
        <div className="min-w-0 space-y-gutter lg:col-span-5 xl:col-span-4">
          <div className="forest-card p-5 lg:p-7">
            <Skeleton className="h-16 w-16 rounded-[18px]" />
            <Skeleton className="mt-6 h-9 w-48" />
            <Skeleton className="mt-3 h-4 w-32" />
            <Skeleton className="mt-5 h-6 w-36" />
            <Skeleton className="mt-6 h-9 w-full" />
          </div>
          <Skeleton className="h-[140px] rounded-card" />
          <Skeleton className="h-[168px] rounded-card" />
        </div>
        <div className="bento min-w-0 items-start lg:col-span-7 xl:col-span-8 xl:grid-cols-2">
          <div className="min-w-0 space-y-gutter">
            {rows(2)}
            {rows(3)}
          </div>
          <div className="min-w-0 space-y-gutter">
            {rows(5)}
            {rows(3)}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
