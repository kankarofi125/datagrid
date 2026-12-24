import type { ReactNode } from "react";
import { PageShell } from "@/components/motion/PageChrome";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

/*
 * Placeholders for the pages of the app: the same tiles in the same places, still empty.
 * The content then arrives on tiles that are already there.
 */

function Loading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

function Forest({ className }: { className?: string }) {
  return (
    <div className={cn("forest-card flex flex-col justify-between p-5 lg:p-7", className)}>
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-12 w-3/5 max-w-72 rounded-[14px]" />
    </div>
  );
}

function Tile({ className, children }: { className?: string; children?: ReactNode }) {
  return <div className={cn("surface p-4 lg:p-5", className)}>{children}</div>;
}

function Rows({ count, className }: { count: number; className?: string }) {
  return (
    <div className={cn("space-y-5", className)}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-11 w-11 shrink-0 rounded-control" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <Loading label="Loading your dashboard">
      <div className="space-y-gutter px-3 pb-3 lg:hidden">
        <div className="flex items-center gap-3 pt-[max(12px,env(safe-area-inset-top,12px))]">
          <Skeleton className="h-11 w-11 rounded-control" />
          <Skeleton className="h-5 w-28" />
        </div>
        <Forest className="min-h-48" />
        <div className="bento grid-cols-2">
          <div className="amber-card h-24" />
          <Tile className="h-24" />
        </div>
        <div className="bento grid-cols-3 md:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <Tile key={i} className="aspect-[1.12] md:aspect-square" />
          ))}
        </div>
        <Tile>
          <Rows count={4} />
        </Tile>
      </div>

      <div className="hidden px-gutter lg:block">
        <div className="bento items-start xl:grid-cols-12">
          <div className="bento xl:col-span-8">
            <div className="bento grid-cols-8 grid-rows-2">
              <Forest className="col-span-5 row-span-2 min-h-[17rem]" />
              <div className="amber-card col-span-3" />
              <div className="bento col-span-3 grid-cols-2">
                <Tile />
                <Tile />
              </div>
            </div>
            <div className="bento grid-cols-6">
              {Array.from({ length: 6 }, (_, i) => (
                <Tile key={i} className="h-28" />
              ))}
            </div>
            <Tile>
              <Skeleton className="mb-6 h-5 w-32" />
              <Rows count={6} />
            </Tile>
          </div>
          <div className="space-y-gutter xl:col-span-4">
            <Tile className="h-[23rem]" />
            <Tile className="h-52" />
          </div>
        </div>
      </div>
    </Loading>
  );
}

export function WalletSkeleton() {
  return (
    <Loading label="Loading your wallet">
      <PageShell>
        <div className="grid gap-gutter lg:grid-cols-12 lg:items-start">
          <div className="space-y-gutter lg:col-span-7 xl:col-span-8">
            <Forest className="min-h-52 lg:min-h-64" />
            <div className="grid grid-cols-3 gap-gutter">
              <div className="amber-card h-24 lg:h-28" />
              <Tile className="h-24 lg:h-28" />
              <div className="forest-card h-24 lg:h-28" />
            </div>
            <Tile>
              <Skeleton className="mb-7 h-5 w-28" />
              <Rows count={6} />
            </Tile>
          </div>
          <div className="space-y-gutter lg:col-span-5 xl:col-span-4">
            <Tile className="h-72" />
            <Tile className="h-52" />
          </div>
        </div>
      </PageShell>
    </Loading>
  );
}

export function HistorySkeleton() {
  return (
    <Loading label="Loading your activity">
      <PageShell>
        <div className="grid gap-gutter lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start">
          <div className="space-y-gutter">
            <div className="forest-card flex h-[6.5rem] flex-col justify-between p-5">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-7 w-32" />
            </div>
            <Tile className="h-[11rem] lg:h-80" />
          </div>
          <div className="space-y-gutter">
            {[4, 2, 3].map((rows, i) => (
              <Tile key={i}>
                <Skeleton className="mb-5 h-4 w-24" />
                <Rows count={rows} />
              </Tile>
            ))}
          </div>
        </div>
      </PageShell>
    </Loading>
  );
}

export function AnalyticsSkeleton() {
  return (
    <Loading label="Loading your insights">
      <PageShell>
        <div className="bento grid-cols-1 sm:grid-cols-2 xl:grid-cols-12">
          <Forest className="min-h-[25rem] sm:col-span-2 xl:col-span-8" />
          <div className="contents xl:col-span-4 xl:flex xl:flex-col xl:gap-gutter">
            <Tile className="min-h-56 xl:flex-1" />
            <div className="moss-panel min-h-36" />
          </div>
          {[0, 1, 2].map((i) => (
            <Tile key={i} className={cn("min-h-80 xl:col-span-4", i === 2 && "sm:col-span-2")} />
          ))}
        </div>
      </PageShell>
    </Loading>
  );
}
