"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { PinField } from "@/components/auth/PinField";
import { readPinProblem, type PinProblem, type PinReply } from "@/lib/pin-feedback";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { Sheet } from "@/components/ui/Sheet";
import { Icon } from "@/components/ui/Icon";
import { LoadFailure } from "@/components/ui/Skeleton";
import { Pill, Switch } from "@/components/settings/SettingsUI";
import {
  detectNetwork,
  NETWORK_LABELS,
  toLocalPhone,
  type NetworkCode,
} from "@/lib/phone";
import { formatNaira, formatPrice } from "@/lib/money";
import { SchedulesSkeleton } from "@/components/schedules/SchedulesSkeleton";
import { PlanCalendar } from "@/components/schedules/PlanCalendar";
import { PageShell } from "@/components/motion/PageChrome";
import { Glyph } from "@/components/ui/Glyph";
import { cn } from "@/lib/cn";
import { Select } from "@/components/ui/Select";
import { describeSchedule, planDays, previewNextRun } from "./next-run";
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
  /** Pausing, starting again or deleting did not go through. */
  const [listError, setListError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [pending, start] = useTransition();
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Schedule | null>(null);

  const formRef = useRef<HTMLElement>(null);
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
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((s) => {
        setSchedules(s.schedules || []);
        setLoaded(true);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  /** False when the server did not say yes: the schedule is then still as it was. */
  async function change(url: string, init: RequestInit): Promise<boolean> {
    const done = await fetch(url, init).then((r) => r.ok, () => false);
    await load();
    return done;
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => load());
    return () => cancelAnimationFrame(frame);
  }, []);

  // The form opens as a tile: take the customer to it, and back again when it closes.
  useEffect(() => {
    if (!formOpen) return;
    formRef.current?.focus({ preventScroll: true });
    formRef.current?.scrollIntoView({ block: "nearest" });
    return () => {
      // The button that opens the form is not drawn while it is open: focus the one that returns.
      document.querySelector<HTMLElement>("[data-new-schedule]")?.focus({ preventScroll: true });
    };
  }, [formOpen]);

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
        // It may have been saved. The server knows a repeat within two minutes, not one much later.
        setError("No answer yet. Try again now, or check your schedules first if you come back later.");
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
    setListError(null);
    start(async () => {
      const done = await change("/api/schedules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, isActive: !isActive }),
      });
      if (!done) {
        setListError(
          isActive
            ? "We could not confirm the pause. Check the schedule below and try again."
            : "We could not confirm that it is on again. Check the schedule below and try again."
        );
      }
    });
  }

  function remove(id: string) {
    setMsg(null);
    setListError(null);
    start(async () => {
      const done = await change(`/api/schedules?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!done) setListError("We could not confirm the delete. Check the list below and try again.");
    });
  }

  function openForm() {
    setService((current) => current ?? offered[0] ?? null);
    setError(null);
    setPinProblem(null);
    setMsg(null);
    setListError(null);
    setFormOpen(true);
  }

  function closeForm() {
    setPin("");
    setFormOpen(false);
  }

  if (loading || (!prices && !pricesFailed)) {
    return <SchedulesSkeleton />;
  }

  // Never "No schedules yet" to someone whose schedules did not load.
  if (!loaded) {
    return (
      <LoadFailure
        title="Your schedules did not load"
        onRetry={() => {
          setLoading(true);
          void load();
        }}
      />
    );
  }

  const nextRun = previewNextRun(frequency, dayOfWeek, hourWat);
  const days = planDays(schedules);
  const empty = schedules.length === 0;
  // Not drawn while the form is open: the form has its own button.
  const newButton = offered.length > 0 && !formOpen && (
    <Button type="button" fullWidth size="lg" data-new-schedule onClick={openForm}>
      <Icon name="plus" size={18} />
      New schedule
    </Button>
  );

  return (
    <PageShell>
      <h1 className="sr-only">Auto-pay schedules</h1>

      <div className="bento lg:grid-cols-12 lg:items-start">
        <section
          aria-label="Planned purchases"
          className={cn(
            "surface rise p-5 lg:col-span-5 lg:p-6 xl:col-span-4",
            (empty || formOpen) && "max-lg:order-2"
          )}
        >
          <PlanCalendar days={days} />
          <p className="mt-4 text-[13px] leading-snug text-ink/65">
            Your wallet is charged only when a schedule runs, at the price on that day.
          </p>
          {!empty && newButton && <div className="mt-4">{newButton}</div>}
        </section>

        <div className="min-w-0 space-y-gutter lg:col-span-7 xl:col-span-8">
          {pricesFailed ? (
            <div role="alert" className="rise flex flex-wrap items-center justify-between gap-3 rounded-card bg-warning-soft px-5 py-4 text-sm font-semibold text-warning">
              Prices could not load, so schedules cannot be added.
              <Button type="button" variant="ghost" size="sm" className="h-11 lg:h-9" onClick={reload}>
                Try again
              </Button>
            </div>
          ) : (
            offered.length === 0 && (
              <p className="rise rounded-card bg-warning-soft px-5 py-4 text-sm font-semibold text-warning">
                Schedules cannot be added right now.
              </p>
            )
          )}

          {msg && (
            <p className="rise flex items-center gap-2 rounded-card bg-success-soft px-5 py-4 text-sm font-semibold text-success" role="status">
              <Icon name="check-circle" size={18} />
              {msg}
            </p>
          )}

          {listError && (
            <p className="rise flex items-start gap-2 rounded-card bg-danger-soft px-5 py-4 text-sm font-semibold text-danger" role="alert">
              <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
              {listError}
            </p>
          )}

          {formOpen && (
            <section
              ref={formRef}
              tabIndex={-1}
              aria-labelledby="schedule-form-title"
              onKeyDown={(event) => {
                if (event.key === "Escape") closeForm();
              }}
              className="surface rise scroll-mt-24 p-5 lg:p-6"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 id="schedule-form-title" className="display text-[26px] text-ink">
                  New schedule
                </h2>
                <button
                  type="button"
                  onClick={closeForm}
                  aria-label="Close new schedule"
                  className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-control bg-well text-ink hover:bg-well-2"
                >
                  <Icon name="x" size={18} />
                </button>
              </div>
              <div className="max-w-xl">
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
                  <p className="flex items-start gap-2 rounded-control bg-well px-3.5 py-3 text-[13px] text-ink" aria-live="polite">
                    <Icon name="calendar" size={16} className="mt-0.5 shrink-0 text-ink/65" />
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
              </div>
            </section>
          )}

          {empty ? (
            !formOpen && (
              <section className="surface rise p-5 lg:p-8" style={step(1)}>
                <Glyph name="autopay" size={44} />
                <h2 className="display mt-5 text-[30px] text-ink lg:text-[36px]">No schedules yet</h2>
                <p className="mt-2 max-w-sm text-[15px] leading-snug text-ink/72">
                  Set up a top-up once, for example 1GB every Friday at 18:00, and it runs on its own.
                </p>
                {newButton && <div className="mt-6 max-w-xs">{newButton}</div>}
              </section>
            )
          ) : (
            <ul className="surface rise overflow-hidden" style={step(1)}>
              {schedules.map((s) => {
                const what =
                  s.planName || (s.amount != null ? `${formatNaira(s.amount)} airtime` : "Top-up");
                return (
                  <li key={s.id} className="border-line px-4 py-4 [&+li]:border-t sm:px-5">
                    <div className="flex items-start gap-3">
                      <span className="icon-tile shrink-0 max-sm:hidden">
                        <Glyph name={s.service === "AIRTIME" ? "airtime" : "data"} size={22} cut="var(--well)" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="break-words text-[15px] font-bold leading-snug text-ink">{what}</h2>
                        <p className="num mt-0.5 text-[13px] text-ink/65">To {s.phone}</p>
                        <p className="mt-0.5 text-[13px] text-ink/65">
                          {describeSchedule(s.frequency, s.dayOfWeek, s.hourWat, s.minuteWat)}
                        </p>
                      </div>
                      <Switch
                        checked={s.isActive}
                        label={`${what} to ${s.phone}: active`}
                        disabled={pending}
                        onClick={() => toggle(s.id, s.isActive)}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3 sm:pl-14">
                      {s.isActive ? (
                        <p className="num min-w-0 text-[13px] font-semibold text-ink">
                          Next run {formatNigeriaDateTime(s.nextRunAt)}
                        </p>
                      ) : (
                        <Pill tone="warning">Paused</Pill>
                      )}
                      <Button
                        type="button"
                        variant="soft"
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
        </div>
      </div>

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
    </PageShell>
  );
}
