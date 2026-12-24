"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  detectNetwork,
  formatPhoneDisplay,
  NETWORK_LABELS,
  toLocalPhone,
  type NetworkCode,
} from "@/lib/phone";
import { formatNaira, formatPrice } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { DashboardBeneficiary, DashboardProps, DashboardQuickPlan } from "./types";
import { step } from "@/components/layout/motion";

const TABS = [
  { key: "data", code: "DATA", label: "Data" },
  { key: "airtime", code: "AIRTIME", label: "Airtime" },
  { key: "electricity", code: "ELECTRICITY", label: "Electricity" },
  { key: "cable", code: "CABLE", label: "Cable" },
] as const;
type TabMode = (typeof TABS)[number]["key"];

const NETWORK_PILLS: { code: NetworkCode; label: string; dot: string }[] = [
  { code: "MTN", label: "MTN", dot: "bg-mtn" },
  { code: "AIRTEL", label: "Airtel", dot: "bg-airtel" },
  { code: "GLO", label: "Glo", dot: "bg-glo" },
  { code: "NINEMOBILE", label: "9mobile", dot: "bg-ninemobile" },
];

const AIRTIME_AMOUNTS = [500, 1000, 2000];
const DISCO_QUICK = ["IKEDC", "EKEDC", "AEDC", "IBEDC", "KEDCO", "PHED"];
const CABLE_QUICK = ["DStv", "GOtv", "StarTimes"];

/** "500MB SME (7-Day)" -> size "500MB", type "SME"; the validity has its own line. */
function splitPlanName(name: string): { size: string; type: string } {
  const match = /^([\d.]+\s?[KMGT]B)\s*(.*)$/i.exec(name.replace(/\s*\([^)]*\)\s*$/, "").trim());
  return match ? { size: match[1], type: match[2] } : { size: name, type: "" };
}

export function InstantTopUpCard({
  selfPhone,
  services,
  quickPlans,
  beneficiaries,
  order,
}: {
  /** Place in the page's entrance sequence. */
  order: number;
  selfPhone: string;
  services: DashboardProps["services"];
  quickPlans: DashboardQuickPlan[];
  beneficiaries: DashboardBeneficiary[];
}) {
  const router = useRouter();
  const tabs = TABS.filter((tab) => services[tab.code]);
  const [picked, setPicked] = useState<TabMode>("data");
  const mode = (tabs.find((tab) => tab.key === picked) ?? tabs[0])?.key;
  // The first panel arrives with the card; only a change of service animates it.
  const [switched, setSwitched] = useState(false);
  const defaultPhone = beneficiaries[0]?.phone || selfPhone || "";
  const [phone, setPhone] = useState(defaultPhone);
  const [manualNetwork, setManualNetwork] = useState<NetworkCode>(() => {
    return detectNetwork(defaultPhone) || "MTN";
  });
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [airtimeAmount, setAirtimeAmount] = useState<number>(1000);

  const detected = detectNetwork(phone);
  const activeNetwork: NetworkCode = detected || manualNetwork;

  const networkPlans = useMemo(() => {
    const matches = quickPlans.filter((p) => p.networkCode === activeNetwork);
    return matches.slice(0, 3);
  }, [quickPlans, activeNetwork]);

  const activePlan =
    networkPlans.find((p) => p.id === selectedPlanId) ||
    networkPlans[Math.min(1, Math.max(0, networkPlans.length - 1))] ||
    networkPlans[0] ||
    null;

  const savedLabel = useMemo(() => {
    const cleaned = toLocalPhone(phone);
    if (!cleaned) return null;
    const matchedBen = beneficiaries.find((b) => toLocalPhone(b.phone || "") === cleaned);
    if (matchedBen) return `Saved · ${matchedBen.label}`;
    if (selfPhone && toLocalPhone(selfPhone) === cleaned) return "My number";
    if (detected) return `${NETWORK_LABELS[detected]} number`;
    return null;
  }, [phone, beneficiaries, selfPhone, detected]);

  function handleContinue() {
    const cleaned = toLocalPhone(phone) || phone.replace(/\D/g, "");
    if (mode === "data") {
      const qs = new URLSearchParams({ service: "data" });
      if (cleaned) qs.set("phone", cleaned);
      if (activePlan) qs.set("planId", activePlan.id);
      router.push(`/services?${qs.toString()}`);
      return;
    }
    if (mode === "airtime") {
      const qs = new URLSearchParams({ service: "airtime" });
      if (cleaned) qs.set("phone", cleaned);
      qs.set("amount", String(airtimeAmount));
      router.push(`/services?${qs.toString()}`);
      return;
    }
    router.push(`/services?service=${mode}`);
  }

  if (!mode) return null;

  return (
    <section
      className="surface rise flex flex-col gap-4 p-5 lg:p-6"
      style={step(order)}
      data-reveal
    >
      <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Quick top-up</h2>

      <div className="segmented flex [&>button]:px-1.5" role="tablist" aria-label="Service type">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mode === key}
            onClick={() => {
              setPicked(key);
              if (key !== mode) setSwitched(true);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div key={mode} className={cn("flex flex-col gap-4", switched && "rise [--i:0]")}>
        {mode === "data" || mode === "airtime" ? (
          <>
            <div className="grid grid-cols-4 gap-2" role="group" aria-label="Network">
              {NETWORK_PILLS.map((net) => {
                const active = activeNetwork === net.code;
                return (
                  <button
                    key={net.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setManualNetwork(net.code);
                      setSelectedPlanId("");
                    }}
                    className="option-card pressable flex h-14 min-w-0 flex-col items-center justify-center gap-1.5 text-xs font-semibold"
                  >
                    <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", net.dot)} />
                    {net.label}
                  </button>
                );
              })}
            </div>

            <div className="flex h-12 items-center justify-between gap-2 rounded-control border border-line-strong bg-card pl-3.5 pr-2 focus-within:border-navy focus-within:ring-3 focus-within:ring-steel-light/40">
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0803 123 4567"
                aria-label="Recipient phone number"
                className="num w-0 min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-ink placeholder:font-medium placeholder:text-ink/40 focus:outline-none"
              />
              {savedLabel ? (
                <span className="max-w-[45%] shrink-0 truncate rounded-lg bg-well px-2 py-1 text-xs font-medium text-steel">
                  {savedLabel}
                </span>
              ) : selfPhone ? (
                <button
                  type="button"
                  onClick={() => setPhone(formatPhoneDisplay(selfPhone))}
                  className="min-h-8 shrink-0 rounded-lg px-2 text-xs font-semibold text-brand hover:bg-brand-soft"
                >
                  Use my number
                </button>
              ) : null}
            </div>

            {mode === "data" ? (
              <div className="grid grid-cols-3 gap-2">
                {networkPlans.length > 0 ? (
                  networkPlans.map((plan) => {
                    const active = activePlan?.id === plan.id;
                    const { size, type } = splitPlanName(plan.name);
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        aria-pressed={active}
                        title={plan.name}
                        onClick={() => setSelectedPlanId(plan.id)}
                        className="option-card pressable min-w-0 px-2.5 py-2.5 text-left"
                      >
                        <span className="block truncate text-[13px] font-semibold">{size}</span>
                        <span className="num block truncate text-sm font-bold">
                          {formatPrice(plan.price)}
                        </span>
                        <span className="num block truncate text-[11px] text-ink/60">
                          {type ? `${type} · ` : ""}
                          {plan.validityDays} {plan.validityDays === 1 ? "day" : "days"}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="col-span-3 rounded-control bg-well px-3 py-3 text-center text-[13px] text-ink/72">
                    See all {NETWORK_LABELS[activeNetwork]} plans in Services
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {AIRTIME_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    aria-pressed={airtimeAmount === amt}
                    onClick={() => setAirtimeAmount(amt)}
                    className="option-card pressable num h-12 text-sm font-bold"
                  >
                    {formatNaira(amt, { compact: true })}
                  </button>
                ))}
              </div>
            )}

            <Button size="lg" fullWidth onClick={handleContinue} className="min-w-0">
              <span className="truncate">
                {mode === "data"
                  ? activePlan
                    ? `Buy ${activePlan.name} · ${formatPrice(activePlan.price)}`
                    : `Continue to ${NETWORK_LABELS[activeNetwork]} data`
                  : `Buy ${formatNaira(airtimeAmount, { compact: true })} airtime`}
              </span>
              <Icon name="arrow-right" size={18} />
            </Button>
          </>
        ) : mode === "electricity" ? (
          <>
            <p className="text-[13px] leading-relaxed text-ink/65">
              Check a prepaid or postpaid meter, pay the bill and get your token.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {DISCO_QUICK.map((disco) => (
                <button
                  key={disco}
                  type="button"
                  onClick={() => router.push("/services?service=electricity")}
                  className="option-card pressable h-12 text-[13px] font-semibold"
                >
                  {disco}
                </button>
              ))}
            </div>
            <Button size="lg" fullWidth onClick={handleContinue}>
              Pay electricity bill
              <Icon name="arrow-right" size={18} />
            </Button>
          </>
        ) : (
          <>
            <p className="text-[13px] leading-relaxed text-ink/65">
              Check your smartcard or IUC number, then renew your TV package.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {CABLE_QUICK.map((tv) => (
                <button
                  key={tv}
                  type="button"
                  onClick={() => router.push("/services?service=cable")}
                  className="option-card pressable flex h-16 flex-col items-center justify-center gap-1 text-[13px] font-semibold"
                >
                  <Icon name="tv" size={18} className="text-steel" />
                  {tv}
                </button>
              ))}
            </div>
            <Button size="lg" fullWidth onClick={handleContinue}>
              Renew cable TV
              <Icon name="arrow-right" size={18} />
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
