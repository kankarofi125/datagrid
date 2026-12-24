import type { CSSProperties } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Icon, type IconName } from "@/components/ui/Icon";
import { formatNaira } from "@/lib/money";
import { CARRIERS, carrierOf, formatSize } from "@/components/marketing/parts";
import { OnScreen } from "@/components/marketing/OnScreen";
import { cn } from "@/lib/cn";
import motion from "./HeroScene.module.css";

type ScenePlan = {
  sizeMb: number;
  retailPrice: number;
  type: string;
  name: string;
  networkCode: string;
};

const TILES: { icon: IconName; label: string }[] = [
  { icon: "data", label: "Data" },
  { icon: "phone", label: "Airtime" },
  { icon: "bolt", label: "Power" },
  { icon: "tv", label: "Cable" },
  { icon: "cap", label: "Exam pin" },
  { icon: "id-card", label: "ID slips" },
  { icon: "calendar", label: "Schedule" },
  { icon: "grid", label: "More" },
];

/**
 * Illustrative product scene for the landing hero. Sample values only, apart
 * from the plan price, which comes from the live catalogue.
 */
export function HeroScene({ plan }: { plan?: ScenePlan }) {
  const carrier = carrierOf(plan?.networkCode ?? "MTN") ?? CARRIERS[0];
  const planLabel = plan
    ? `${carrier.name} ${formatSize(plan.sizeMb)} ${plan.type}`
    : `${carrier.name} 1 GB`;

  return (
    <OnScreen className={cn("bezel", motion.panel)}>
      <div
        role="img"
        aria-label="Illustration of DataGrid on a phone: a wallet balance, service shortcuts, a delivered data receipt and an electricity token."
        className="bezel-inner moss-panel @container relative h-[640px] overflow-hidden sm:h-[610px]"
      >
        <div aria-hidden className="absolute inset-0">
          {/* Phone */}
          <div className={cn(motion.phone, "absolute left-1/2 top-7 w-[258px] -translate-x-1/2 rounded-[44px] bg-forest p-2 shadow-lift @md:left-7 @md:translate-x-0 @lg:left-10 @lg:w-[272px] @2xl:left-20")}>
            <div className="h-[640px] overflow-hidden rounded-[36px] bg-canvas">
              <div className="flex items-center justify-between px-5 pt-3">
                <span className="num text-[11px] font-semibold text-forest">9:41</span>
                <span className="h-5 w-20 rounded-full bg-forest" />
                <span className="flex items-center gap-1 text-forest">
                  <Icon name="signal" size={13} />
                  <Icon name="data" size={13} />
                </span>
              </div>

              <div className="px-3.5 pt-4">
                <div className="flex items-center justify-between">
                  <BrandLogo className="w-7" alt="" />
                </div>

                <div data-reveal="up" className={cn(motion.balance, "forest-card mt-3 p-4")}>
                  <p className="text-[11px] text-moss-light">Wallet balance</p>
                  <p className="num mt-1 text-[26px] font-bold leading-tight">
                    ₦12,450<span className="text-base font-semibold text-moss-light">.00</span>
                  </p>
                  <div className="mt-3 flex gap-2">
                    <span className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand px-2.5 text-[11px] font-semibold">
                      <Icon name="plus" size={13} />
                      Add money
                    </span>
                    <span className="flex h-8 items-center gap-1.5 rounded-full border border-white/20 px-2.5 text-[11px] font-semibold">
                      <Icon name="send" size={13} />
                      Send
                    </span>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-4 gap-y-3 rounded-card border border-line bg-card px-1.5 py-3">
                  {TILES.map((tile, i) => (
                    <div
                      key={tile.label}
                      data-reveal="pop"
                      className={cn(motion.tile, "flex flex-col items-center gap-1.5")}
                      style={{ "--n": i } as CSSProperties}
                    >
                      <span
                        className={
                          i === 0
                            ? "grid h-10 w-10 place-items-center rounded-control bg-brand-soft text-brand"
                            : "grid h-10 w-10 place-items-center rounded-control bg-well text-forest"
                        }
                      >
                        <Icon name={tile.icon} size={18} />
                      </span>
                      <span className="whitespace-nowrap text-[11px] font-medium text-ink/72">
                        {tile.label}
                      </span>
                    </div>
                  ))}
                </div>

                <div data-reveal="up" className={motion.activity}>
                  <p className="mt-3 px-1 text-[11px] font-semibold text-forest">Recent activity</p>
                  <div className="mt-2 divide-y divide-line rounded-card border border-line bg-card px-3">
                    {(
                      [
                        ["phone", "Airtime", "−₦200"],
                        ["tv", "Cable TV", "−₦2,950"],
                      ] as const
                    ).map(([icon, label, amount]) => (
                      <div key={label} className="flex items-center gap-2.5 py-2.5">
                        <span className="grid h-8 w-8 place-items-center rounded-control bg-well text-forest">
                          <Icon name={icon} size={15} />
                        </span>
                        <span className="flex-1 text-[11px] font-medium text-forest">{label}</span>
                        <span className="num text-xs font-semibold text-forest">{amount}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Token card, only where the panel is wide enough to hold it */}
          <div
            data-reveal="up"
            className={cn(motion.token, "absolute right-4 top-16 hidden w-[216px] @md:block @lg:right-6 @2xl:right-20")}
          >
            <div className={cn(motion.drift, "rounded-card border border-line bg-card p-4 shadow-lift")}>
              <div className="flex items-center gap-2.5">
                <span className="icon-tile-brand">
                  <Icon name="bolt" size={18} />
                </span>
                <span>
                  <span className="block text-[13px] font-semibold text-forest">Token ready</span>
                  <span className="block text-[11px] text-ink/60">Prepaid meter</span>
                </span>
              </div>
              <p className="font-code mt-3 rounded-control bg-well px-3 py-2.5 text-[13px] font-semibold leading-relaxed text-forest">
                4821 0937 5512
                <br />
                6604 3178
              </p>
              <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-forest">
                <Icon name="copy" size={14} />
                Copy token
              </p>
            </div>
          </div>

          {/* Receipt */}
          <div
            data-reveal="up"
            className={cn(motion.receipt, "absolute bottom-4 right-4 w-[236px] @lg:bottom-8 @lg:right-8 @lg:w-[256px] @2xl:right-16")}
          >
            <div className={cn(motion.drift, motion.driftLate, "rounded-card border border-line bg-card p-4 shadow-lift")}>
              <div className="flex items-center justify-between gap-2">
                <span
                  data-reveal="pop"
                  data-reveal-delay="450"
                  className={cn(motion.badge, "inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-semibold text-success")}
                >
                  <span className={cn(motion.tick, "inline-flex")}>
                    <Icon name="check-circle" size={13} />
                  </span>
                  Delivered
                </span>
                <span className={cn("h-2.5 w-2.5 rounded-full", carrier.dot)} />
              </div>
              <p className="num mt-3 text-[28px] font-bold leading-none text-forest">
                {formatNaira(plan?.retailPrice ?? 500)}
              </p>
              <p className="mt-1.5 text-[13px] font-medium text-forest">{planLabel}</p>
              <dl className="mt-3 space-y-1.5 border-t border-dashed border-line-strong pt-3 text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink/60">To</dt>
                  <dd className="num font-semibold text-forest">0803 ••• 4821</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink/60">Ref</dt>
                  <dd className="num font-semibold text-forest">DG-20261222-7KQ4M2XD</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </div>
    </OnScreen>
  );
}
