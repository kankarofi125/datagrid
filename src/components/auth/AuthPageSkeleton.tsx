import {
  AUTH_FRAME,
  AUTH_TILE,
  AUTH_TILE_COLUMN,
  AUTH_TILE_HEIGHT,
} from "@/components/auth/AuthShell";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

/** Instant placeholder for sign-in and sign-up: AuthShell's `start` frame, with the tile in place. */
export function AuthPageSkeleton({ variant = "login" }: { variant?: "login" | "signup" } = {}) {
  const signup = variant === "signup";
  return (
    <div className={AUTH_FRAME} aria-busy="true" aria-label="Loading sign in">
      <span className="sr-only">Loading authentication</span>
      <div aria-hidden className={AUTH_TILE_COLUMN}>
        <div className={cn(AUTH_TILE, AUTH_TILE_HEIGHT[signup ? "short" : "tall"])}>
          <span className="absolute left-3 top-3 inline-flex min-h-11 items-center px-2 lg:left-6 lg:top-6">
            <BrandLogo variant="lockup" className="lg:text-2xl" />
          </span>
          <p className="display absolute bottom-7 left-8 hidden max-w-[9.2em] text-[clamp(2.5rem,4.1vw,4.25rem)] text-white lg:block">
            Data, airtime and bills. <br />
            One wallet.
          </p>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col lg:min-h-dvh lg:pt-20">
        <div className="mx-auto flex w-full max-w-[27.5rem] flex-1 flex-col px-5 pt-7 sm:px-6 lg:justify-center lg:pt-0">
          <Skeleton className="h-10 w-3/5" />
          <Skeleton className="mt-3 h-5 w-4/5" />
          <Skeleton className="mt-6 h-13 w-52 rounded-[16px]" />
          {(signup ? [0, 1, 2] : [0]).map((i) => (
            <Skeleton key={i} className="mt-4 h-16 w-full rounded-[18px]" />
          ))}
          <Skeleton className="mt-4 h-13 w-full rounded-control" />
        </div>
      </div>
    </div>
  );
}

/** Placeholder for the staff sign-in card. */
export function AdminAuthSkeleton() {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-8"
      aria-busy="true"
      aria-label="Loading staff sign in"
    >
      <span className="sr-only">Loading staff sign in</span>
      <div className="w-full max-w-[420px]">
        <div className="surface p-6 sm:p-8">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-9 w-9 rounded-control" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-6 w-14 rounded-full" />
          </div>
          <Skeleton className="mt-7 h-8 w-44" />
          <Skeleton className="mt-1.5 h-[23px] w-full" />
          <Skeleton className="mt-0 h-[23px] w-1/3 sm:hidden" />
          {[0, 1].map((i) => (
            <div key={i} className={i === 0 ? "mt-6" : "mt-4"}>
              <Skeleton className="h-5 w-28" />
              <Skeleton className="mt-1.5 h-12 w-full rounded-control" />
            </div>
          ))}
          <Skeleton className="mt-6 h-12 w-full rounded-control" />
          <Skeleton className="mx-auto mt-5 h-5 w-4/5" />
          <Skeleton className="mx-auto mt-0 h-5 w-1/2 sm:hidden" />
        </div>
        <Skeleton className="mx-auto mt-4 h-11 w-28 rounded-full" />
      </div>
    </div>
  );
}
