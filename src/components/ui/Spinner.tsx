import { Squares } from "@/components/ui/Squares";
import { cn } from "@/lib/cn";

/** The mark with its light going round. Size it with h-/w- classes; 16px if you leave them out. */
export function Spinner({ className, label }: { className?: string; label?: string }) {
  return <Squares busy label={label} className={cn(className || "h-4 w-4")} />;
}
