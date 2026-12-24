"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { PinField } from "@/components/auth/PinField";
import { readPinProblem, type PinProblem, type PinReply } from "@/lib/pin-feedback";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { Sheet } from "@/components/ui/Sheet";
import { Icon } from "@/components/ui/Icon";
import { Pill, Switch } from "@/components/settings/SettingsUI";
import {
  detectNetwork,
  NETWORK_LABELS,
  toLocalPhone,
  type NetworkCode,
} from "@/lib/phone";
import { formatNaira, formatPrice } from "@/lib/money";
import { SkeletonPage } from "@/components/ui/Skeleton";
import { Select } from "@/components/ui/Select";
import { describeSchedule, previewNextRun } from "./next-run";
import { step } from "@/components/layout/motion";
import { usePrices } from "@/hooks/usePrices";

type Service = "DATA" | "AIRTIME";

type Schedule = {
  id: string;
  service: string;
  phone: string;
  planName?: string | null;
  amount: number | null;
  frequency: string;
  dayOfWeek: number | null;
  hourWat: number;
  minuteWat: number;
  nextRunAt: string;
  isActive: boolean;
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function SchedulesPage() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const { prices, failed: pricesFailed, reload } = usePrices();
  const [phone, setPhone] = useState("");
  /** Null until the customer has been shown a default. */
  const [service, setService] = useState<Service | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [amount, setAmount] = useState("500");
  const [frequency, setFrequency] = useState<"DAILY" | "WEEKLY" | "MONTHLY">("WEEKLY");
  const [dayOfWeek, setDayOfWeek] = useState(5);
  const [hourWat, setHourWat] = useState(18);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pinProblem, setPinProblem] = useState<PinProblem | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, start] = useTransition();
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Schedule | null>(null);

  const network = detectNetwork(phone);
  const sells = (kind: Service, code?: NetworkCode) =>
    prices?.networks.some(
      (x) => (!code || x.code === code) && (kind === "DATA" ? x.data : x.airtime)
    ) ?? false;
  const offered = (["DATA", "AIRTIME"] as const).filter((kind) => sells(kind));
  const chosen = offered.find((kind) => kind === service) ?? null;
  const networkOff: NetworkCode | null =
    chosen && network && !sells(chosen, network) ? network : null;
  const filteredPlans = (prices?.plans ?? []).filter(
    (p) => !network || p.networkCode === network
  );
  const plan =
    planId === null ? filteredPlans[0] : filteredPlans.find((p) => p.id === planId);
  const complete = !networkOff && (chosen === "AIRTIME" || (chosen === "DATA" && Boolean(plan)));

  function load() {
    return fetch("/api/schedules")
      .then((r) => r.json())
      .then((s) => setSchedules(s.schedules || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => load());
    return () => cancelAnimationFrame(frame);
  }, []);

  function create() {
    if (!chosen || !complete) return;
    // What is on screen is now the customer's choice: a reload must not swap it.
    if (plan) setPlanId(plan.id);
    start(async () => {
      setError(null);
      setMsg(null);
      const local = toLocalPhone(phone);
      if (!local) {
        setError("Invalid phone");
        return;
      }
      if (pin.length < 4) {
        setError("Enter your 4-digit transaction PIN");
        return;
      }
      let res: Response;
      let data: PinReply;
      try {
        res = await fetch("/api/schedules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            service: chosen,
            phone: local,
            planId: chosen === "DATA" ? plan?.id : undefined,
            amount: chosen === "AIRTIME" ? Number(amount) : undefined,
            networkCode: network,
            frequency,
            dayOfWeek: frequency === "WEEKLY" ? dayOfWeek : undefined,
            hourWat,
            minuteWat: 0,
            pin,
          }),
        });
        data = await res.json();
      } catch {
        // It may have been saved: a second try would add a second schedule.
        setError("No answer yet. Close this and check your schedules before trying again.");
        void load();
        return;
      }
      const problem = res.ok ? null : readPinProblem(data);
      setPinProblem(problem);
      if (problem) return;
      if (!res.ok) {
        setError(data.error || "Failed");
        // Refused as off sale.
        if (res.status === 409) void reload();
        return;
      }
      setPin("");
      setMsg("Schedule created");
      setFormOpen(false);
      load();
    });
  }

  function toggle(id: string, isActive: boolean) {
    setMsg(null);
    start(async () => {
      await fetch("/api/schedules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, isActive: !isActive }),
      });
      load();
    });
  }

  function remove(id: string) {
    setMsg(null);
    start(async () => {
      await fetch(`/api/schedules?id=${id}`, { method: "DELETE" });
      load();
    });
  }

  function openForm() {
    setService((current) => current ?? offered[0] ?? null);
    setError(null);
    setPinProblem(null);
    setMsg(null);
    setFormOpen(true);
  }

  function closeForm() {
    setPin("");
    setFormOpen(false);
  }

  if (loading || (!prices && !pricesFailed)) {
    return <SkeletonPage variant="list" />;
  }

  const nextRun = previewNextRun(frequency, dayOfWeek, hourWat);

  return (
    <div className="mx-auto max-w-5xl px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9">
      <h1 className="sr-only">Auto-pay schedules</h1>

      <div className="rise mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:mb-5">
        <p className="max-w-md text-sm leading-relaxed text-ink/65">
          Repeat data and airtime top-ups. Your wallet is charged only when a schedule runs, at
          the price on that day.
        </p>
        {schedules.length > 0 && offered.length > 0 && (
          <Button type="button" onClick={openForm} className="shrink-0">
            <Icon name="plus" size={18} />
            New schedule
          </Button>
        )}
      </div>

      {pricesFailed ? (
        <div role="alert" className="rise mb-4 flex flex-wrap items-center justify-between gap-3 rounded-control bg-warning-soft px-4 py-3 text-sm font-medium text-warning [--i:0]">
          Prices could not load, so schedules cannot be added.
          <Button type="button" variant="ghost" size="sm" className="h-11 lg:h-9" onClick={reload}>
            Try again
          </Button>
        </div>
      ) : (
        offered.length === 0 && (
          <p className="rise mb-4 rounded-control bg-warning-soft px-4 py-3 text-sm font-medium text-warning [--i:0]">
            Schedules cannot be added right now.
          </p>
        )
      )}

      {msg && (
        <p className="rise mb-4 flex items-center gap-2 rounded-control bg-success-soft [--i:0] px-4 py-3 text-sm font-medium text-success" role="status">
          <Icon name="check-circle" size={18} />
          {msg}
        </p>
      )}

      {schedules.length === 0 ? (
        <section
          className="surface rise flex flex-col items-center px-6 py-12 text-center [--i:1]"
          data-reveal
        >
          <span className="icon-tile-brand">
            <Icon name="repeat" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-ink">No schedules yet</h2>
          <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-ink/65">
            Set up a top-up once, for example 1GB every Friday at 18:00, and it runs on its own.
          </p>
          {offered.length > 0 && (
            <Button type="button" className="mt-5" onClick={openForm}>
              <Icon name="plus" size={18} />
              New schedule
            </Button>
          )}
        </section>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2 lg:gap-5">
          {schedules.map((s, index) => {
            const what =
              s.planName || (s.amount != null ? `${formatNaira(s.amount)} airtime` : "Top-up");
            return (
              <li
                key={s.id}
                className="surface rise flex min-w-0 flex-col p-5"
                style={step(1 + index)}
                data-reveal
              >
                <div className="flex items-start gap-3">
                  <span className="icon-tile shrink-0">
                    <Icon name={s.service === "AIRTIME" ? "phone" : "data"} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-[15px] font-semibold leading-snug text-ink">{what}</h2>
                    <p className="num mt-0.5 text-[13px] text-ink/65">To {s.phone}</p>
                  </div>
                  <Switch
                    checked={s.isActive}
                    label={`${what} to ${s.phone}: active`}
                    disabled={pending}
                    onClick={() => toggle(s.id, s.isActive)}
                  />
                </div>
                <p className="mt-4 flex items-center gap-2 text-[13px] font-medium text-ink">
                  <Icon name="repeat" size={16} className="shrink-0 text-ink/60" />
                  {describeSchedule(s.frequency, s.dayOfWeek, s.hourWat, s.minuteWat)}
                </p>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
                  {s.isActive ? (
                    <p className="min-w-0 text-xs text-ink/65">
                      Next run
                      <span className="num block text-[13px] font-semibold text-ink">
                        {formatNigeriaDateTime(s.nextRunAt)}
                      </span>
                    </p>
                  ) : (
                    <Pill tone="warning">Paused</Pill>
                  )}
                  <Button
                    type="button"
                    variant="danger"
                    aria-label={`Delete schedule: ${what} to ${s.phone}`}
                    className="w-11 shrink-0 px-0"
                    onClick={() => setDeleting(s)}
                  >
                    <Icon name="trash" size={18} />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Sheet open={formOpen} onClose={closeForm} title="New schedule">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            create();
          }}
        >
          <div className="segmented flex" role="group" aria-label="Schedule service">
            {offered.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={chosen === s}
                onClick={() => setService(s)}
                className="max-lg:!min-h-11"
              >
                {s === "DATA" ? "Data bundle" : "Airtime"}
              </button>
            ))}
          </div>
          <PhoneInput
            label="Phone number"
            value={phone}
            onChange={setPhone}
            hint={network ? `Network: ${NETWORK_LABELS[network]}` : undefined}
          />
          {networkOff ? (
            <p role="status" className="rounded-control bg-warning-soft px-3.5 py-3 text-[13px] font-medium text-warning">
              {NETWORK_LABELS[networkOff]} {chosen === "DATA" ? "data" : "airtime"} is not available
              right now.
            </p>
          ) : chosen === "DATA" ? (
            <Select
              label="Plan"
              name="plan"
              value={plan?.id ?? ""}
              onChange={(e) => setPlanId(e.target.value)}
              mono
            >
              {!plan && (
                <option value="" disabled>
                  Choose a plan
                </option>
              )}
              {filteredPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {formatPrice(p.price)}
                </option>
              ))}
            </Select>
          ) : (
            chosen === "AIRTIME" && (
              <Input
                label="Amount (₦)"
                mono
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            )
          )}
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-ink">Repeats</p>
            <div className="segmented flex" role="group" aria-label="Frequency">
              {(["DAILY", "WEEKLY", "MONTHLY"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={frequency === f}
                  onClick={() => setFrequency(f)}
                  className="max-lg:!min-h-11"
                >
                  {f.charAt(0) + f.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>
          {frequency === "WEEKLY" && (
            <div className="rise grid grid-cols-7 gap-1 [--i:0]" role="group" aria-label="Day of week">
              {DAYS.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={dayOfWeek === i}
                  onClick={() => setDayOfWeek(i)}
                  className="chip min-w-0 justify-center px-0! max-lg:min-h-11"
                >
                  {d}
                </button>
              ))}
            </div>
          )}
          <Input
            label="Hour (0 to 23, Nigeria time)"
            type="number"
            min={0}
            max={23}
            value={hourWat}
            onChange={(e) => setHourWat(Number(e.target.value))}
            mono
          />
          <p className="flex items-start gap-2 rounded-control bg-info-soft px-3.5 py-3 text-[13px] text-ink" aria-live="polite">
            <Icon name="calendar" size={16} className="mt-0.5 shrink-0 text-info" />
            {nextRun ? (
              <span>
                {describeSchedule(frequency, dayOfWeek, hourWat, 0)}. First run{" "}
                <span className="num font-semibold">{formatNigeriaDateTime(nextRun)}</span>.
              </span>
            ) : (
              <span>Enter an hour from 0 to 23.</span>
            )}
          </p>
          <PinField
            label="Transaction PIN"
            hint="Your PIN approves these repeat charges."
            value={pin}
            onChange={setPin}
            problem={pinProblem}
            onResetDone={() => setPinProblem(null)}
          />
          {error && (
            <p className="flex items-start gap-1.5 text-[13px] font-medium text-danger" role="alert">
              <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
              {error}
            </p>
          )}
          <Button type="submit" fullWidth size="lg" loading={pending} disabled={pending || pin.length < 4 || !complete}>
            Create schedule
          </Button>
        </form>
      </Sheet>

      <Sheet open={Boolean(deleting)} onClose={() => setDeleting(null)} title="Delete schedule?">
        {deleting && (
          <>
            <p className="text-sm leading-relaxed text-ink/72">
              {deleting.planName ||
                (deleting.amount != null ? `${formatNaira(deleting.amount)} airtime` : "This top-up")}{" "}
              to <span className="num font-semibold text-ink">{deleting.phone}</span> will stop
              repeating. This cannot be undone.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button type="button" variant="ghost" onClick={() => setDeleting(null)}>
                Keep it
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={pending}
                onClick={() => {
                  remove(deleting.id);
                  setDeleting(null);
                }}
              >
                Delete
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}
