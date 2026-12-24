import type { CSSProperties } from "react";
import { CARRIERS } from "@/components/marketing/parts";
import { cn } from "@/lib/cn";

type Row = { code: string; name: string; status: string };

const STATES: Record<string, { label: string; className: string }> = {
  OPERATIONAL: { label: "Available", className: "text-success" },
  DEGRADED: { label: "Degraded", className: "text-warning" },
};

/**
 * Active networks with the status stored in the catalogue. Nothing updates that
 * status automatically yet, so this is not presented as live monitoring.
 */
export function NetworkStatusBoard({
  networks,
  className,
}: {
  networks?: Row[];
  className?: string;
}) {
  return (
    <section
      aria-labelledby="network-status-title"
      // Rises with the hero on tall screens; reveals on scroll where it starts below.
      data-reveal="up"
      style={{ "--i": 5 } as CSSProperties}
      className={cn(
        "rise",
        "surface flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:gap-6 lg:px-6",
        className
      )}
    >
      <h2 id="network-status-title" className="shrink-0 text-sm font-semibold text-forest">
        Supported networks
      </h2>
      {!networks?.length ? (
        <p className="text-sm text-ink/60">The network list is unavailable right now.</p>
      ) : (
        <ul className="grid flex-1 grid-cols-2 gap-2 md:grid-cols-4">
          {networks.map((network) => {
            const carrier = CARRIERS.find((c) => c.code === network.code);
            const state = STATES[network.status] ?? {
              label: "Unavailable",
              className: "text-danger",
            };
            return (
              <li
                key={network.code}
                className="flex items-center gap-3 rounded-control bg-well px-3 py-2.5"
              >
                <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-full", carrier?.dot)} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-forest">
                    {carrier?.name ?? network.name}
                  </span>
                  <span className={cn("block text-xs font-medium", state.className)}>
                    {state.label}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
