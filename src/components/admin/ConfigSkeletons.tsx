import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

/* Loading placeholders of the set-up pages: tiles and forms, not lists. */

function Tile({ className, body }: { className?: string; body: string }) {
  return (
    <div className={cn("surface min-w-0 p-4 lg:px-5", className)}>
      <Skeleton className="h-5 w-32" />
      <Skeleton className={cn("mt-4 w-full rounded-control", body)} />
    </div>
  );
}

export function ProvidersSkeleton() {
  return (
    <div className="space-y-gutter" aria-busy="true" aria-label="Loading providers">
      <span className="sr-only">Loading providers</span>
      <div className="flex justify-end gap-2">
        <Skeleton className="h-11 w-36 rounded-control lg:h-9" />
        <Skeleton className="h-11 w-28 rounded-control lg:h-9" />
      </div>
      <div className="bento lg:grid-cols-12">
        <div className="forest-card p-5 lg:col-span-5">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="mt-3 h-10 w-44" />
          <Skeleton className="mt-3 h-3 w-48" />
        </div>
        <Tile className="lg:col-span-7" body="h-12" />
      </div>
      <Tile body="h-48" />
      <div className="bento md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Tile key={i} body="h-24" />
        ))}
      </div>
    </div>
  );
}

export function GatewaysSkeleton() {
  return (
    <div className="space-y-gutter" aria-busy="true" aria-label="Loading payment gateways">
      <span className="sr-only">Loading payment gateways</span>
      <Skeleton className="h-10 w-full rounded-control" />
      <div className="bento md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Tile key={i} body="h-24" />
        ))}
      </div>
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="bento xl:grid-cols-12" aria-busy="true" aria-label="Loading settings">
      <span className="sr-only">Loading settings</span>
      <Tile className="xl:col-span-8" body="h-40" />
      <Tile className="xl:col-span-4" body="h-40" />
      <Tile className="xl:col-span-12" body="h-24" />
      <Skeleton className="h-[4.25rem] w-full rounded-card xl:col-span-12" />
    </div>
  );
}

export function WalletsSkeleton() {
  return (
    <div className="bento lg:grid-cols-12" aria-busy="true" aria-label="Loading wallet adjustments">
      <span className="sr-only">Loading wallet adjustments</span>
      <Tile className="lg:col-span-5 xl:col-span-4" body="h-80" />
      <Tile className="lg:col-span-7 xl:col-span-8" body="h-40" />
    </div>
  );
}

export function TeamSkeleton() {
  return (
    <div className="bento items-start xl:grid-cols-12" aria-busy="true" aria-label="Loading admin access">
      <span className="sr-only">Loading admin access</span>
      <Tile className="xl:col-span-4" body="h-80" />
      <Tile className="xl:col-span-8" body="h-32" />
    </div>
  );
}

