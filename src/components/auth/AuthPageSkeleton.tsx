import {
  AUTH_ART_COLUMN,
  AUTH_ART_FRAME,
  AUTH_HERO_SIZE,
  AUTH_PANEL_ART,
  AuthWaves,
} from "@/components/auth/AuthWaves";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

/**
 * Instant route placeholder for login/signup.
 * Same boxes as AuthShell's `wave` scene, with the real ribbon art.
 */
export function AuthPageSkeleton({
  variant = "login",
}: {
  variant?: "login" | "signup";
} = {}) {
  const signup = variant === "signup";
  return (
    <div
      className={cn(
        "relative flex min-h-dvh flex-col overflow-x-clip bg-canvas",
        AUTH_HERO_SIZE[signup ? "short" : "tall"],
        AUTH_PANEL_ART
      )}
      aria-busy="true"
      aria-label="Loading sign in"
    >
      <span className="sr-only">Loading authentication</span>

      <div aria-hidden className={AUTH_ART_COLUMN}>
        <div className={AUTH_ART_FRAME}>
          <div className="h-full w-full lg:overflow-hidden lg:rounded-[28px] dark:lg:ring-1 dark:lg:ring-white/10">
            <div className="h-full lg:hidden">
              <AuthWaves variant="header" short={signup} intro="hold" />
            </div>
            <div className="hidden h-full lg:block">
              <AuthWaves variant="panel" intro="hold" />
            </div>
          </div>
        </div>
      </div>

      <div className="absolute left-5 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] flex min-h-11 items-center sm:left-6 lg:left-12 lg:top-12">
        <BrandLogo variant="lockup" tone="inverse" priority />
      </div>

      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-2">
        <div
          className={cn(
            "relative flex h-[var(--hero)] flex-col justify-end px-6 sm:max-lg:mx-auto sm:max-lg:w-full sm:max-lg:max-w-[448px] lg:sticky lg:top-0 lg:h-dvh lg:min-h-[592px] lg:self-start lg:px-12 lg:pb-14 xl:px-14 xl:pb-16",
            signup ? "pb-7" : "pb-12"
          )}
        >
          <Skeleton className="h-8 w-3/5 bg-white/15 lg:h-12" />
          <Skeleton className="mt-2 h-4 w-4/5 bg-white/10 lg:mt-5" />
        </div>

        <div className="flex min-w-0 flex-1 flex-col pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:min-h-dvh lg:pt-20">
          <div
            className={cn(
              "mx-auto w-full max-w-[448px] px-5 sm:px-6 lg:my-auto lg:pt-0",
              signup ? "pt-3" : "pt-5"
            )}
          >
            <div className="flex flex-col gap-4 sm:gap-5">
              {!signup && <Skeleton className="h-[52px] w-[248px] rounded-full" />}
              <div className="flex flex-col gap-2">
                {(signup ? [false, true, true] : [true]).map((hint, i) => (
                  <div key={i}>
                    <div className="flex h-[58px] items-center gap-4 border-b border-line-strong">
                      <Skeleton className="h-5 w-5 rounded-full" />
                      <Skeleton className="h-4 w-32" />
                    </div>
                    {hint && <Skeleton className="mb-[4.5px] mt-[9px] h-3 w-40" />}
                  </div>
                ))}
              </div>
              <Skeleton className="h-12 w-full rounded-control" />
              <Skeleton className="mx-auto h-4 w-24" />
              <Skeleton className="h-12 w-full rounded-control" />
              <Skeleton className="mx-auto my-3 h-4 w-44" />
            </div>
          </div>
          <div className="mt-auto px-5 pt-6 sm:px-6">
            <Skeleton className="mx-auto h-9 w-full max-w-[340px]" />
          </div>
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
