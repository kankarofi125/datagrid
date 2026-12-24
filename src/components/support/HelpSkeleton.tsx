import { PageShell } from "@/components/motion/PageChrome";
import { Skeleton } from "@/components/ui/Skeleton";

/** Mirrors AppSupportCenter. */
export function HelpSkeleton() {
  return (
    <PageShell>
      <div aria-busy="true" aria-label="Loading help" className="bento lg:grid-cols-12 lg:items-start">
        <span className="sr-only">Loading help</span>
        <div className="contents lg:col-span-7 lg:flex lg:flex-col lg:gap-gutter">
          <div className="forest-card order-1 p-5 lg:p-7">
            <Skeleton className="h-10 w-64 max-w-full" />
            <Skeleton className="mt-5 h-13 w-full" />
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="mt-2 flex h-14 items-center">
                <Skeleton className="h-4 w-3/4" />
              </div>
            ))}
          </div>
          <Skeleton className="order-3 h-[560px] rounded-card" />
        </div>
        <div className="contents lg:col-span-5 lg:flex lg:flex-col lg:gap-gutter">
          <div className="bento order-2 grid-cols-2">
            <Skeleton className="h-28 rounded-card" />
            <Skeleton className="h-28 rounded-card" />
          </div>
          <Skeleton className="order-4 h-72 rounded-card" />
        </div>
      </div>
    </PageShell>
  );
}
