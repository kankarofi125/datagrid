"use client";

import { useSearchParams } from "next/navigation";
import { HUB_SPANS } from "@/components/services/ServiceHub";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

/** The tiles of a checkout: choices on the left, the forest summary on the right, the pay bar on phones. */
export function CheckoutSkeleton() {
  return (
    <div className="px-3 pb-8 lg:px-gutter lg:pb-gutter" aria-busy="true" aria-label="Loading form">
      <span className="sr-only">Loading form</span>
      <div className="bento grid-cols-1 lg:grid-cols-12">
        <div className="min-w-0 space-y-gutter lg:col-span-7 xl:col-span-8">
          <div className="surface space-y-3.5 p-4 lg:p-6">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-12 w-full rounded-control sm:w-72" />
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-14 w-full rounded-control" />
            </div>
            <Skeleton className="h-14 w-full rounded-[18px]" />
          </div>
          <div className="surface space-y-3.5 p-4 lg:p-6">
            <Skeleton className="h-6 w-16" />
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-32 rounded-[18px]" />
              ))}
            </div>
          </div>
        </div>
        <div className="forest-card hidden min-h-[26rem] flex-col self-start p-6 lg:col-span-5 lg:flex xl:col-span-4 xl:p-7">
          <Skeleton className="h-7 w-32" />
          <Skeleton className="mt-auto h-12 w-48" />
          <Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="mt-4 h-13 w-full rounded-control" />
        </div>
      </div>
      <div
        data-paybar
        className="on-forest fixed inset-x-0 bottom-0 z-30 rounded-t-card bg-forest px-4 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pt-3 lg:hidden"
      >
        <div className="mx-auto flex max-w-lg md:max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-13 w-[44%] max-w-52 rounded-control" />
        </div>
      </div>
    </div>
  );
}

function HubSkeleton() {
  return (
    <div className="px-3 pb-3 pt-1 lg:px-gutter lg:pb-gutter lg:pt-0" aria-busy="true" aria-label="Loading services">
      <span className="sr-only">Loading services</span>
      <div className="bento auto-rows-[8rem] grid-cols-2 lg:auto-rows-[13rem] lg:grid-cols-4">
        {HUB_SPANS.map((span, i) => (
          <div
            key={i}
            className={cn("flex flex-col justify-between p-4 lg:p-6", i === 0 ? "forest-card" : "surface", span)}
          >
            <Skeleton className="h-9 w-9 rounded-control" />
            <Skeleton className="h-5 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** /services is the hub or a checkout, depending on what was asked for. */
export function ServicesSkeleton() {
  const params = useSearchParams();
  if (!["service", "phone", "planId", "amount"].some((key) => params.get(key))) return <HubSkeleton />;
  return (
    <>
      <div className="flex gap-gutter overflow-hidden px-3 pb-gutter pt-1 lg:grid lg:grid-cols-6 lg:px-gutter lg:pt-0" aria-hidden>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="surface flex h-[5.5rem] w-[5.5rem] shrink-0 flex-col justify-between p-3 lg:h-24 lg:w-auto lg:p-4">
            <Skeleton className="h-6 w-6" />
            <Skeleton className="h-3 w-12" />
          </div>
        ))}
      </div>
      <CheckoutSkeleton />
    </>
  );
}
