import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { CARRIERS, carrierOf, formatSize } from "@/components/marketing/parts";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { siteHref } from "@/lib/domains";

export type BentoPlan = {
  id: string;
  sizeMb: number;
  validityDays: number;
  retailPrice: number;
  type: string;
  networkCode: string;
};

function BentoCard({
  index,
  label,
  title,
  line,
  icon,
  forest = false,
  className,
  children,
}: {
  index: string;
  label: string;
  title: string;
  line: string;
  icon: IconName;
  forest?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <li data-reveal="up" className={cn("min-w-0", className)}>
      <Link href={siteHref("/signup")} className="bezel surface-interactive group flex h-full flex-col">
        <div
          className={cn(
            "flex flex-1 flex-col p-5 sm:p-7",
            forest ? "forest-card rounded-bezel-inner" : "bezel-inner"
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <p className={cn("eyebrow", forest && "text-moss-light")}>
              {index} · {label}
            </p>
            <span
              aria-hidden
              className={cn(
                "grid h-10 w-10 shrink-0 place-items-center rounded-full transition group-hover:bg-brand group-hover:text-white",
                forest ? "bg-white/10 text-white" : "bg-well text-forest"
              )}
            >
              <Icon name={icon} />
            </span>
          </div>
          <h3 className={cn("mt-3 text-xl font-semibold tracking-[-0.015em] sm:text-2xl", forest ? "text-white" : "text-forest")}>
            {title}
          </h3>
          <p className={cn("mt-2 max-w-md text-sm leading-relaxed", forest ? "text-moss-light" : "text-ink/72")}>
            {line}
          </p>
          <div aria-hidden className="mt-auto pt-6">
            {children}
          </div>
        </div>
      </Link>
    </li>
  );
}

const SLIPS: { name: string; icon: IconName }[] = [
  { name: "NIN slip", icon: "id-card" },
  { name: "BVN slip", icon: "shield" },
  { name: "TIN lookup", icon: "receipt" },
  { name: "CAC check", icon: "bank" },
];

/** A tick that pops once its card has landed. */
function Tick({ children }: { children: ReactNode }) {
  return (
    <span data-reveal="pop" data-reveal-delay="500" className="inline-flex shrink-0">
      {children}
    </span>
  );
}

export function ServicesBento({ plans }: { plans: BentoPlan[] }) {
  return (
    <ul className="grid gap-4 lg:grid-cols-12 lg:gap-5">
      <BentoCard
        index="01"
        label="Data"
        title="Data bundles for all four networks"
        line="SME, corporate gifting and gifting plans, with the price shown before you pay."
        icon="data"
        className="lg:col-span-7"
      >
        {plans.length === 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {CARRIERS.map((c) => (
              <span
                key={c.code}
                className="flex items-center justify-center gap-2 rounded-control border border-line bg-card py-4 text-sm font-semibold text-forest"
              >
                <span className={cn("h-2.5 w-2.5 rounded-full", c.dot)} />
                {c.name}
              </span>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {plans.map((plan, i) => (
              <div
                key={plan.id}
                className={cn(
                  "rounded-control border p-3 sm:p-4",
                  i === 0 ? "border-brand bg-brand-soft" : "border-line bg-card"
                )}
              >
                <p className="flex items-center justify-between text-[11px] font-medium text-ink/60">
                  <span className="flex items-center gap-1.5">
                    <span className={cn("h-2 w-2 rounded-full", carrierOf(plan.networkCode)?.dot)} />
                    {carrierOf(plan.networkCode)?.name}
                  </span>
                  {i === 0 && (
                    <Tick>
                      <Icon name="check-circle" size={14} className="text-brand" />
                    </Tick>
                  )}
                </p>
                <p className="num mt-2 text-xl font-bold text-forest sm:text-2xl">{formatSize(plan.sizeMb)}</p>
                <p className="text-[11px] text-ink/60">{plan.validityDays} days</p>
                <p className="num mt-2 text-[13px] font-bold text-forest sm:text-sm">
                  {formatNaira(plan.retailPrice, { compact: true })}
                </p>
              </div>
            ))}
          </div>
        )}
      </BentoCard>

      <BentoCard
        index="02"
        label="Airtime"
        title="Airtime top-up"
        line="Type a number, confirm the network and choose an amount."
        icon="phone"
        className="lg:col-span-5"
      >
        <div className="rounded-control border border-line-strong bg-card px-3.5 py-2.5">
          <p className="text-[11px] text-ink/60">Phone number</p>
          <div className="flex items-center justify-between">
            <p className="num text-base font-semibold text-forest">0803 ••• 4821</p>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-forest">
              <span className="h-2 w-2 rounded-full bg-mtn" />
              MTN
            </span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {["₦100", "₦200", "₦500", "₦1,000"].map((amount, i) => (
            <span
              key={amount}
              className={cn(
                "num grid h-10 place-items-center rounded-full border text-[13px] font-semibold",
                i === 2 ? "border-forest bg-forest text-white" : "border-line bg-card text-forest"
              )}
            >
              {amount}
            </span>
          ))}
        </div>
        <div className="mt-3 flex gap-4 text-[11px] text-ink/60">
          {CARRIERS.map((c) => (
            <span key={c.code} className="flex items-center gap-1.5">
              <span className={cn("h-2 w-2 rounded-full", c.dot)} />
              {c.name}
            </span>
          ))}
        </div>
      </BentoCard>

      <BentoCard
        index="03"
        label="Electricity"
        title="Prepaid and postpaid power"
        line="Check the name on the meter before paying. Your token stays on the receipt."
        icon="bolt"
        forest
        className="lg:col-span-5"
      >
        <div className="rounded-control border border-white/12 bg-white/6 p-3.5">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-success-bright">
            <Tick>
              <Icon name="check-circle" size={16} />
            </Tick>
            Meter name confirmed
          </p>
          <p className="num mt-1 text-xs text-moss-light">Meter 4501 •••• 882</p>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 rounded-control bg-card px-3.5 py-3">
          <div className="min-w-0">
            <p className="text-[11px] text-ink/60">Token</p>
            <p className="font-code text-[13px] font-semibold text-forest sm:text-sm">4821 0937 5512 6604 3178</p>
          </div>
          <Icon name="copy" size={18} className="shrink-0 text-forest" />
        </div>
      </BentoCard>

      <BentoCard
        index="04"
        label="Cable TV"
        title="Renew DStv, GOtv and StarTimes"
        line="Verify the smartcard or IUC number, pick a bouquet and pay from your wallet."
        icon="tv"
        className="lg:col-span-7"
      >
        <div className="mb-2 flex items-center justify-between gap-3 rounded-control border border-line-strong bg-card px-3.5 py-2.5 sm:mb-3">
          <div>
            <p className="text-[11px] text-ink/60">Smartcard / IUC number</p>
            <p className="num text-base font-semibold text-forest">7032 •••• 519</p>
          </div>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-success">
            <Tick>
              <Icon name="check-circle" size={16} />
            </Tick>
            Verified
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
          {["DStv", "GOtv", "StarTimes"].map((name, i) => (
            <div
              key={name}
              className={cn(
                "flex items-center justify-between rounded-control border p-3.5",
                i === 0 ? "border-brand bg-brand-soft" : "border-line bg-card"
              )}
            >
              <span className="text-sm font-semibold text-forest">{name}</span>
              <Icon
                name={i === 0 ? "check-circle" : "chevron-right"}
                size={16}
                className={i === 0 ? "text-brand" : "text-ink/40"}
              />
            </div>
          ))}
        </div>
      </BentoCard>

      <BentoCard
        index="05"
        label="Exam pins"
        title="WAEC, NECO and NABTEB pins"
        line="Buy result checker pins and copy them from your receipt whenever you need them."
        icon="cap"
        className="lg:col-span-6"
      >
        <div className="rounded-control border border-dashed border-line-strong bg-well p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-forest">WAEC result checker</span>
            <Icon name="copy" size={16} className="text-forest" />
          </div>
          <p className="font-code mt-2 text-sm font-semibold text-forest">PIN •••• •••• 7392</p>
        </div>
      </BentoCard>

      <BentoCard
        index="06"
        label="Identity"
        title="Identity slips and checks"
        line="Retrieve NIN and BVN slips and run TIN or CAC checks for records you are authorised to access."
        icon="id-card"
        className="lg:col-span-6"
      >
        <div className="grid grid-cols-2 gap-2">
          {SLIPS.map((slip) => (
            <span
              key={slip.name}
              className="flex items-center gap-2 rounded-control border border-line bg-card px-3 py-2.5 text-[13px] font-medium text-forest"
            >
              <Icon name={slip.icon} size={16} />
              {slip.name}
            </span>
          ))}
        </div>
      </BentoCard>
    </ul>
  );
}
