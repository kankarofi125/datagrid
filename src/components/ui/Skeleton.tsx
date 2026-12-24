import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "skeleton skeleton-shimmer",
        className
      )}
      aria-hidden
      {...props}
    />
  );
}

export function LoadFailure({
  title = "Couldn’t load this page",
  message = "Check your connection and try again.",
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div className="px-3.5 py-4 lg:p-6" role="alert">
      <div className="surface p-5 lg:max-w-xl">
        <span className="icon-tile bg-danger-soft text-danger">
          <Icon name="alert" />
        </span>
        <h1 className="mt-3 text-base font-semibold text-ink">{title}</h1>
        <p className="mt-1 text-[13px] leading-relaxed text-ink/65">{message}</p>
        <Button onClick={onRetry} className="mt-4">
          Try again
        </Button>
      </div>
    </div>
  );
}
