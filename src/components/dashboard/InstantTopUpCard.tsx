"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  detectNetwork,
  formatPhoneDisplay,
  NETWORK_COLORS,
  NETWORK_LABELS,
  toLocalPhone,
  type NetworkCode,
} from "@/lib/phone";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { DashboardBeneficiary, DashboardQuickPlan } from "./types";

type TabMode = "data" | "airtime" | "electricity" | "cable";

const NETWORK_PILLS: { code: NetworkCode; label: string; dot: string }[] = [
  { code: "MTN", label: "MTN", dot: "#f5b800" },
  { code: "AIRTEL", label: "Airtel", dot: "#e4002b" },
  { code: "GLO", label: "Glo", dot: "#2fb344" },
  { code: "NINEMOBILE", label: "9mobile", dot: "#008751" },
];

const AIRTIME_AMOUNTS = [500, 1000, 2000];
const DISCO_QUICK = ["IKEDC", "EKEDC", "AEDC", "IBEDC", "KEDCO", "PHED"];
const CABLE_QUICK = ["DStv", "GOtv", "StarTimes"];

export function InstantTopUpCard({
  selfPhone,
  quickPlans,
  beneficiaries,
}: {
  selfPhone: string;
  quickPlans: DashboardQuickPlan[];
  beneficiaries: DashboardBeneficiary[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<TabMode>("data");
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
    if (selfPhone && toLocalPhone(selfPhone) === cleaned) return "My line";
    if (detected) return `${NETWORK_LABELS[detected]} line`;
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

  return (
    <section className="app-card flex h-full flex-col justify-between gap-3.5 p-5 xl:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
          Instant Top-Up
        </h2>
        <div
          className="inline-flex rounded-[11px] border border-ink/[0.07] bg-[#f5f4ef] p-[3px]"
          role="tablist"
          aria-label="Service type"
        >
          {(
            [
              ["data", "Data"],
              ["airtime", "Airtime"],
              ["electricity", "Power"],
              ["cable", "Cable"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              onClick={() => setMode(key)}
              className={cn(
                "rounded-[8px] px-2.5 py-1 text-[11px] font-semibold transition",
                mode === key
                  ? "bg-[#07291d] text-white shadow-xs"
                  : "text-ink/52 hover:text-ink"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === "data" || mode === "airtime" ? (
        <>
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Network">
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
                  className={cn(
                    "pressable flex h-9 items-center justify-center gap-1.5 rounded-[11px] border px-1.5 text-[11.5px] font-semibold whitespace-nowrap transition",
                    active
                      ? "border-[#07291d] bg-[#07291d] text-white"
                      : "border-ink/[0.07] bg-[#f5f4ef] text-ink/72 hover:border-ink/20"
                  )}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: net.dot }}
                  />
                  {net.label}
                </button>
              );
            })}
          </div>

          <div className="flex h-[42px] items-center justify-between gap-2 rounded-[13px] border border-ink/10 bg-[#f8f7f3] px-3.5 focus-within:border-green focus-within:bg-white focus-within:ring-2 focus-within:ring-green/15">
            <input
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0803 123 4567"
              aria-label="Recipient phone number"
              className="font-mono-num min-w-0 flex-1 bg-transparent text-[13.5px] font-semibold text-ink placeholder:text-ink/35 focus:outline-none"
            />
            {savedLabel ? (
              <span className="shrink-0 text-[11px] font-semibold text-green">
                {savedLabel}
              </span>
            ) : selfPhone ? (
              <button
                type="button"
                onClick={() => setPhone(formatPhoneDisplay(selfPhone))}
                className="shrink-0 text-[11px] font-semibold text-green hover:underline"
              >
                Use my line
              </button>
            ) : null}
          </div>

          {mode === "data" ? (
            <div className="grid grid-cols-3 gap-2">
              {networkPlans.length > 0 ? (
                networkPlans.map((plan) => {
                  const active = activePlan?.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={cn(
                        "pressable rounded-[12px] border px-2.5 py-2 text-left transition",
                        active
                          ? "border-green bg-green/[0.08]"
                          : "border-ink/[0.08] bg-[#f8f7f3] hover:border-ink/20"
                      )}
                    >
                      <p className="truncate text-[12px] font-bold text-ink">
                        {plan.name}
                      </p>
                      <p className="font-mono-num mt-0.5 truncate text-[10.5px] font-semibold text-green">
                        {formatNaira(plan.retailPrice, { compact: true })} ·{" "}
                        {plan.validityDays}d
                      </p>
                    </button>
                  );
                })
              ) : (
                <div className="col-span-3 rounded-[12px] border border-dashed border-ink/15 bg-[#f8f7f3] px-3 py-2.5 text-center text-xs text-ink/55">
                  Browse all {NETWORK_LABELS[activeNetwork]} bundles in Services
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {AIRTIME_AMOUNTS.map((amt) => {
                const active = airtimeAmount === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAirtimeAmount(amt)}
                    className={cn(
                      "pressable rounded-[12px] border px-2.5 py-2 text-left transition",
                      active
                        ? "border-green bg-green/[0.08]"
                        : "border-ink/[0.08] bg-[#f8f7f3] hover:border-ink/20"
                    )}
                  >
                    <p className="font-num text-[13px] font-bold text-ink">
                      {formatNaira(amt, { compact: true })}
                    </p>
                    <p className="mt-0.5 text-[10.5px] font-medium text-ink/50">
                      Instant VTU
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={handleContinue}
            className="pressable flex h-[44px] w-full items-center justify-center gap-2 rounded-[13px] bg-gradient-to-br from-[#168653] to-[#0c5837] px-4 text-[13px] font-semibold text-white shadow-[0_10px_22px_-12px_rgba(22,134,83,0.85)] transition hover:brightness-105"
          >
            {mode === "data" ? (
              activePlan ? (
                <>
                  Buy {activeNetwork} {activePlan.name} ·{" "}
                  {formatNaira(activePlan.retailPrice, { compact: true })} →
                </>
              ) : (
                <>Continue to {NETWORK_LABELS[activeNetwork]} Data →</>
              )
            ) : (
              <>
                Buy {NETWORK_LABELS[activeNetwork]} Airtime ·{" "}
                {formatNaira(airtimeAmount, { compact: true })} →
              </>
            )}
          </button>
        </>
      ) : mode === "electricity" ? (
        <div className="flex flex-1 flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <p className="text-xs leading-relaxed text-ink/58">
              Validate prepaid or postpaid meters across major Nigerian DisCos and receive your token instantly.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {DISCO_QUICK.map((disco) => (
                <button
                  key={disco}
                  type="button"
                  onClick={() => router.push("/services?service=electricity")}
                  className="pressable flex h-10 items-center justify-center gap-1.5 rounded-[11px] border border-ink/[0.08] bg-[#f8f7f3] text-xs font-semibold text-ink transition hover:border-green/35 hover:bg-white"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: "#f2a63d" }}
                  />
                  {disco}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={handleContinue}
            className="pressable flex h-[44px] w-full items-center justify-center gap-2 rounded-[13px] bg-gradient-to-br from-[#168653] to-[#0c5837] px-4 text-[13px] font-semibold text-white shadow-[0_10px_22px_-12px_rgba(22,134,83,0.85)]"
          >
            Pay Electricity Bill →
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <p className="text-xs leading-relaxed text-ink/58">
              Verify your smartcard or IUC number first and renew your TV bouquet without downtime.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {CABLE_QUICK.map((tv) => (
                <button
                  key={tv}
                  type="button"
                  onClick={() => router.push("/services?service=cable")}
                  className="pressable flex h-12 flex-col items-center justify-center rounded-[12px] border border-ink/[0.08] bg-[#f8f7f3] text-xs font-semibold text-ink transition hover:border-green/35 hover:bg-white"
                >
                  <span>{tv}</span>
                  <span
                    className="mt-0.5 text-[10px] font-medium"
                    style={{ color: NETWORK_COLORS.NINEMOBILE }}
                  >
                    Instant IUC
                  </span>
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={handleContinue}
            className="pressable flex h-[44px] w-full items-center justify-center gap-2 rounded-[13px] bg-gradient-to-br from-[#168653] to-[#0c5837] px-4 text-[13px] font-semibold text-white shadow-[0_10px_22px_-12px_rgba(22,134,83,0.85)]"
          >
            Renew Cable TV →
          </button>
        </div>
      )}
    </section>
  );
}
