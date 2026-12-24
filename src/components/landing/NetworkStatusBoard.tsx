import Link from "next/link";
import { carrierOf } from "@/components/marketing/parts";
import { cn } from "@/lib/cn";

type Row = { code: string; name: string; status: string };

const STATES: Record<string, { label: string; className: string }> = {
  OPERATIONAL: { label: "Available", className: "text-success" },
  DEGRADED: { label: "Slow at the moment", className: "text-warning" },
};

/**
 * Active networks with the status stored in the catalogue. Nothing updates that
 * status automatically yet, so this is not presented as live monitoring.
 */
export function NetworkStatusBoard({ networks, className }: { networks?: Row[]; className?: string }) {
  if (!networks?.length) return null;
  return (
    <section aria-label="Networks" className={className}>
      <ul className="bento grid-cols-2 lg:grid-cols-4">
        {networks.map((network) => {
          const carrier = carrierOf(network.code);
          const state = STATES[network.status] ?? { label: "Unavailable", className: "text-danger" };
          return (
            <li key={network.code} data-reveal="up">
              <Link
                href={carrier ? `/rates/${carrier.slug}` : "/rates"}
                className="surface surface-interactive flex items-center gap-3.5 p-4 lg:p-5"
              >
                <span aria-hidden className={cn("h-9 w-9 shrink-0 rounded-[11px]", carrier?.dot)} />
                <span className="min-w-0">
                  <span className="display block truncate text-lg lg:text-xl">{carrier?.name ?? network.name}</span>
                  <span className={cn("mt-1 block text-[13px] font-semibold", state.className)}>{state.label}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
