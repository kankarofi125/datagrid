import { PageShell } from "@/components/motion/PageChrome";
import { Skeleton } from "@/components/ui/Skeleton";

/** Mirrors the Refer page. */
export function ReferralsSkeleton() {
  return (
    <PageShell>
      <div aria-busy="true" aria-label="Loading referrals" className="bento lg:grid-cols-12 lg:items-start">
        <span className="sr-only">Loading referrals</span>
        <div className="forest-card p-5 lg:col-span-7 lg:p-8 xl:col-span-8">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-3 h-12 w-64 max-w-full" />
          <Skeleton className="mt-6 h-11 w-full" />
          <Skeleton className="mt-3 h-13 w-72 max-w-full" />
        </div>
        <Skeleton className="h-[258px] rounded-card lg:col-span-5 lg:self-stretch xl:col-span-4" />
        <Skeleton className="h-32 rounded-card lg:col-span-7 xl:col-span-8" />
        <Skeleton className="h-64 rounded-card lg:col-span-5 xl:col-span-4" />
      </div>
    </PageShell>
  );
}
