import { PageShell } from "@/components/motion/PageChrome";
import { Skeleton } from "@/components/ui/Skeleton";

/** Mirrors the Agent page: one forest tile beside what agents get. */
export function AgentSkeleton() {
  return (
    <PageShell>
      <div aria-busy="true" aria-label="Loading agent and API" className="bento lg:grid-cols-12">
        <span className="sr-only">Loading agent and API</span>
        <div className="forest-card p-5 lg:col-span-8 lg:min-h-[420px] lg:p-8">
          <Skeleton className="h-11 w-11" />
          <Skeleton className="mt-8 h-6 w-28" />
          <Skeleton className="mt-3 h-12 w-4/5" />
          <Skeleton className="mt-3 h-4 w-full max-w-md" />
          <Skeleton className="mt-2 h-4 w-2/3 max-w-xs" />
          <Skeleton className="mt-6 h-13 w-44" />
        </div>
        <Skeleton className="h-72 rounded-card lg:col-span-4 lg:h-auto" />
      </div>
    </PageShell>
  );
}
