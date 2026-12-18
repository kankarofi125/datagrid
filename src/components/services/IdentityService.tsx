"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { DesktopOnly, MobileOnly } from "@/components/layout/Responsive";
import { MotionMobileHeader } from "@/components/motion/PageChrome";
import { Reveal } from "@/components/motion/Reveal";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { SkeletonPage } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";
import {
  downloadIdentitySlip,
  shareIdentitySlip,
  type IdentitySlipData,
  type SlipTemplate,
} from "@/lib/identity-slip-export";
import { formatNaira } from "@/lib/money";

type IdentityCatalogItem = {
  code: string;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  category: string;
  inputLabel: string;
  inputPlaceholder: string;
  inputHint: string;
  supportsPremiumSlip: boolean;
  requiresCompanyType: boolean;
  price: number;
};

type VerifyResponse = {
  ok: boolean;
  balance?: number;
  error?: string;
  transaction?: {
    orderRef: string;
    amount: number;
    deliveredAt?: string;
    maskedIdentifier: string;
    statusTrail?: { at: string; status: string; note?: string }[];
  };
  verification?: {
    serviceCode: string;
    serviceName: string;
    sandboxMode: boolean;
    verified: boolean;
    responseCode: string;
    message: string;
    reference: string | null;
    supportsPremiumSlip: boolean;
    subjectName: string | null;
    record: IdentitySlipData["record"];
  };
};

const CAC_TYPES = ["RC", "BN", "IT", "LP", "LLP"] as const;

function formatNinDisplay(nin?: string): string {
  if (!nin) return "—";
  const digits = nin.replace(/\D/g, "");
  if (digits.length === 11) {
    return `${digits.slice(0, 4)}  ${digits.slice(4, 7)}  ${digits.slice(7)}`;
  }
  return nin;
}

export default function IdentityService({
  selfPhone,
  initialCode,
}: {
  selfPhone?: string;
  initialCode?: string;
}) {
  const router = useRouter();
  const { runBlocking } = useBlockingLoader();
  const [services, setServices] = useState<IdentityCatalogItem[]>([]);
  const [configured, setConfigured] = useState(true);
  const [sandboxMode, setSandboxMode] = useState(false);
  const [selectedCode, setSelectedCode] = useState<string>("");
  const [identifier, setIdentifier] = useState("");
  const [companyType, setCompanyType] = useState<string>("RC");
  const [consent, setConsent] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Confirmation & PIN sheet state
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [status, setStatus] = useState<"idle" | "processing" | "delivered" | "failed">("idle");
  const [trail, setTrail] = useState<{ at: string; status: string; note?: string }[]>([]);
  const [pending, start] = useTransition();

  // Verified result + slip export studio state
  const [slipResult, setSlipResult] = useState<IdentitySlipData | null>(null);
  const [slipTemplate, setSlipTemplate] = useState<SlipTemplate>("premium");
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/identity/catalog").then((r) => r.json()),
      fetch("/api/wallet").then((r) => r.json()),
    ])
      .then(([cat, wallet]) => {
        const list: IdentityCatalogItem[] = cat.services || [];
        setServices(list);
        setConfigured(cat.configured !== false);
        setSandboxMode(Boolean(cat.sandboxMode));
        const wanted = initialCode?.toUpperCase();
        const match = wanted ? list.find((item) => item.code === wanted) : null;
        if (match) setSelectedCode(match.code);
        else if (list[0]) setSelectedCode(list[0].code);
        if (wallet.balance != null) setBalance(Number(wallet.balance));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [initialCode]);

  const activeService = useMemo(
    () => services.find((s) => s.code === selectedCode) || services[0] || null,
    [services, selectedCode]
  );

  function selectService(code: string) {
    setSelectedCode(code);
    setIdentifier("");
    setError(null);
    setExportNote(null);
  }

  function validateClientInput(): string | null {
    if (!activeService) return "Select a verification service";
    const trimmed = identifier.trim();
    if (!trimmed) return `Enter ${activeService.inputLabel.toLowerCase()}`;

    if (
      activeService.code === "NIN_VERIFY" ||
      activeService.code === "NIN_TIN" ||
      activeService.code === "BVN_VERIFY"
    ) {
      const digits = trimmed.replace(/\D/g, "");
      if (digits.length !== 11) {
        return `${activeService.code === "BVN_VERIFY" ? "BVN" : "NIN"} must be exactly 11 digits`;
      }
    } else if (activeService.code === "NIN_PHONE") {
      const digits = trimmed.replace(/\D/g, "");
      if (!/^0[789][01]\d{8}$/.test(digits)) {
        return "Enter a valid 11-digit Nigerian phone number";
      }
    } else if (activeService.code === "CAC_CHECK") {
      const clean = trimmed
        .toUpperCase()
        .replace(/^(RC|BN|IT|LP|LLP)[\s-]*/i, "")
        .replace(/[^A-Z0-9]/g, "");
      if (clean.length < 3) return "Enter a valid RC/BN registration number";
    } else if (activeService.code === "VEHICLE_PLATE") {
      const plate = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (plate.length < 5) return "Enter a valid Nigerian plate number";
    }

    if (!consent) {
      return "Please confirm data-subject consent before running this verification";
    }
    if (balance != null && balance < activeService.price) {
      return "Insufficient wallet balance — fund your wallet to continue";
    }
    return null;
  }

  function openConfirm() {
    const err = validateClientInput();
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setPin("");
    setStatus("idle");
    setTrail([]);
    setOpen(true);
  }

  function runVerification(pinCode?: string) {
    if (!activeService) return;
    const code = pinCode ?? pin;
    if (code.length < 4) return;
    if (pinCode) setPin(pinCode);

    start(async () => {
      await runBlocking(async () => {
        setStatus("processing");
        setError(null);
        setExportNote(null);

        const res = await fetch("/api/identity/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            serviceCode: activeService.code,
            identifier: identifier.trim(),
            companyType: activeService.requiresCompanyType ? companyType : undefined,
            consent,
            pin: code,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as VerifyResponse;

        if (!res.ok || !data.ok || !data.verification || !data.transaction) {
          setStatus("failed");
          setError(data.error || "Verification could not be completed");
          if (data.balance != null) setBalance(data.balance);
          return;
        }

        if (data.balance != null) setBalance(data.balance);
        setTrail(data.transaction.statusTrail || []);
        setStatus("delivered");

        const nextSlip: IdentitySlipData = {
          orderRef: data.transaction.orderRef,
          reference: data.verification.reference,
          serviceCode: data.verification.serviceCode,
          serviceName: data.verification.serviceName,
          sandboxMode: data.verification.sandboxMode,
          verified: data.verification.verified,
          issuedAt: data.transaction.deliveredAt || new Date().toISOString(),
          subjectName: data.verification.subjectName,
          record: data.verification.record,
        };
        setSlipResult(nextSlip);
        setSlipTemplate(data.verification.supportsPremiumSlip ? "premium" : "standard");
        setOpen(false);
        router.refresh();
      });
    });
  }

  async function handleExport(
    action: "download" | "share",
    format: "image" | "pdf"
  ) {
    if (!slipResult || exportBusy) return;
    const key = `${action}-${format}`;
    setExportBusy(key);
    setExportNote(null);
    try {
      if (action === "download") {
        const filename = await downloadIdentitySlip(slipResult, slipTemplate, format);
        setExportNote(`Saved ${filename}`);
      } else {
        const res = await shareIdentitySlip(slipResult, slipTemplate, format);
        if (res.outcome === "shared") setExportNote("Slip shared successfully.");
        else if (res.outcome === "downloaded") {
          setExportNote(`Downloaded ${res.filename} — ready to attach & share.`);
        }
      }
    } catch {
      setExportNote("Could not prepare slip file. Please retry.");
    } finally {
      setExportBusy(null);
    }
  }

  if (loading) {
    return <SkeletonPage variant="form" />;
  }

  if (!configured || services.length === 0) {
    return (
      <div className="px-4 py-8 sm:px-6 lg:px-8">
        <Card className="mx-auto max-w-xl p-6 text-center">
          <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-green">
            Identity &amp; Verification
          </p>
          <h2 className="mt-2 text-lg font-bold text-ink">
            Identity checks are currently paused
          </h2>
          <p className="mt-2 text-sm text-ink/65">
            NIN, BVN, TIN, and CAC verification channels will appear here as soon as
            they are enabled.
          </p>
        </Card>
      </div>
    );
  }

  const slipStudio = slipResult ? (
    <section className="space-y-4">
      <div className="overflow-hidden rounded-[22px] border border-green/25 bg-white shadow-[0_20px_50px_-34px_rgba(7,45,32,0.35)]">
        <div className="bg-gradient-to-r from-[#05261a] via-[#0d4a33] to-[#167a50] px-5 py-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-[#f2b84b]">
                {slipResult.serviceName}
              </p>
              <h3 className="mt-1 text-lg font-bold leading-tight text-white">
                {slipResult.verified
                  ? slipResult.subjectName || "Record Verified"
                  : "Record Not Found"}
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              {slipResult.sandboxMode && (
                <span className="font-mono-num rounded-full border border-amber-300/40 bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
                  SANDBOX
                </span>
              )}
              <span
                className={cn(
                  "font-mono-num rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
                  slipResult.verified
                    ? "border-emerald-300/40 bg-emerald-400/20 text-emerald-100"
                    : "border-red-300/40 bg-red-400/20 text-red-100"
                )}
              >
                {slipResult.verified ? "VERIFIED" : "NOT FOUND"}
              </span>
            </div>
          </div>
          <p className="font-mono-num mt-1.5 text-[11px] text-white/70">
            Ref: {slipResult.orderRef}
            {slipResult.reference ? ` · ${slipResult.reference.slice(0, 14)}` : ""}
          </p>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* Template switcher for NIN / NIN-by-Phone */}
          {slipResult.verified &&
            (slipResult.serviceCode === "NIN_VERIFY" ||
              slipResult.serviceCode === "NIN_PHONE") && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper/70 px-3 py-2">
                <span className="font-mono-num text-[10.5px] font-semibold uppercase tracking-wider text-ink/55">
                  Slip layout
                </span>
                <div className="inline-flex rounded-lg border border-line bg-white p-0.5">
                  {(
                    [
                      ["premium", "Premium Card"],
                      ["standard", "Full Report"],
                    ] as const
                  ).map(([tpl, label]) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => setSlipTemplate(tpl)}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-semibold transition",
                        slipTemplate === tpl
                          ? "bg-[#06261a] text-white"
                          : "text-ink/65 hover:text-ink"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

          {/* Live visual preview */}
          {slipResult.verified ? (
            <>
              <div className="flex flex-col gap-4 rounded-2xl border border-line bg-paper/55 p-4 sm:flex-row sm:items-center">
                {slipResult.record.photoDataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={slipResult.record.photoDataUrl}
                    alt="Verified identity portrait"
                    className="h-28 w-24 shrink-0 rounded-xl border border-line object-cover shadow-xs"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  {slipResult.record.tin && (
                    <div>
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-green">
                        Tax Identification Number (TIN)
                      </p>
                      <p className="font-mono-num text-xl font-bold tracking-wide text-ink">
                        {slipResult.record.tin}
                      </p>
                    </div>
                  )}
                  {slipResult.record.nin && (
                    <div>
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/50">
                        National Identification Number
                      </p>
                      <p className="font-mono-num text-lg font-bold tracking-wider text-[#06261a]">
                        {formatNinDisplay(slipResult.record.nin)}
                      </p>
                    </div>
                  )}
                  {slipResult.record.bvn && (
                    <div>
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/50">
                        Bank Verification Number
                      </p>
                      <p className="font-mono-num text-lg font-bold tracking-wider text-[#06261a]">
                        {slipResult.record.bvn}
                      </p>
                    </div>
                  )}
                  {slipResult.record.rcNumber && (
                    <div>
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/50">
                        CAC Registration
                      </p>
                      <p className="font-mono-num text-base font-bold text-[#06261a]">
                        {slipResult.record.companyType || "RC"} {slipResult.record.rcNumber} ·{" "}
                        <span className="text-green">
                          {slipResult.record.companyStatus || "Verified"}
                        </span>
                      </p>
                    </div>
                  )}
                  {slipResult.record.vehicleNumber && (
                    <div>
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/50">
                        Vehicle Plate
                      </p>
                      <p className="font-mono-num text-lg font-bold text-[#06261a]">
                        {slipResult.record.vehicleNumber}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Field breakdown grid */}
              {slipResult.record.fields.length > 0 && (
                <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {slipResult.record.fields.map((f) => (
                    <div
                      key={`${f.label}-${f.value}`}
                      className="rounded-xl border border-line/80 bg-white px-3.5 py-2.5"
                    >
                      <dt className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/48">
                        {f.label}
                      </dt>
                      <dd className="mt-0.5 break-words text-[13px] font-semibold text-ink">
                        {f.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              {/* CAC Directors */}
              {slipResult.record.directors && slipResult.record.directors.length > 0 && (
                <div className="space-y-2">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/52">
                    Registered Officers &amp; Directors ({slipResult.record.directors.length})
                  </p>
                  <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper/45">
                    {slipResult.record.directors.map((d, idx) => (
                      <li
                        key={`${d.name}-${idx}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{d.name}</p>
                          {d.address && (
                            <p className="truncate text-[11px] text-ink/55">{d.address}</p>
                          )}
                        </div>
                        <span className="font-mono-num shrink-0 rounded-full bg-green/10 px-2 py-0.5 text-[10px] font-semibold text-green">
                          {d.role}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* PDF & PNG Download / Share toolbar (strictly image & PDF — zero plain-text sharing) */}
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => handleExport("download", "pdf")}
                  disabled={Boolean(exportBusy)}
                >
                  {exportBusy === "download-pdf" ? "Building…" : "Download PDF"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleExport("download", "image")}
                  disabled={Boolean(exportBusy)}
                >
                  {exportBusy === "download-image" ? "Saving…" : "Save PNG"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleExport("share", "image")}
                  disabled={Boolean(exportBusy)}
                >
                  {exportBusy === "share-image" ? "Sharing…" : "Share Image"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleExport("share", "pdf")}
                  disabled={Boolean(exportBusy)}
                >
                  {exportBusy === "share-pdf" ? "Sharing…" : "Share PDF"}
                </Button>
              </div>
              {exportNote && (
                <p className="text-xs font-medium text-green" role="status">
                  {exportNote}
                </p>
              )}
            </>
          ) : (
            <p className="rounded-xl border border-danger/20 bg-danger/[0.06] px-3.5 py-3 text-sm text-danger">
              No matching record was returned by the registry for that identifier. Double-check
              your digits before trying again.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11px] text-ink/55">
            <span>
              Privacy (NDPA): Full biodata &amp; portraits are not stored permanently — save
              your PDF/PNG slip now.
            </span>
            <button
              type="button"
              onClick={() => {
                setSlipResult(null);
                setIdentifier("");
                setConsent(false);
              }}
              className="font-mono-num font-semibold text-green hover:underline"
            >
              Run another lookup →
            </button>
          </div>
        </div>
      </div>
    </section>
  ) : null;

  const form = activeService ? (
    <div className="space-y-5">
      {sandboxMode && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900">
          <span>
            <strong>Sandbox Mode Active:</strong> Verification lookups currently return
            Prembly test data while live onboarding completes.
          </span>
          <span className="font-mono-num shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold">
            TEST
          </span>
        </div>
      )}

      {/* Service Grid Selector */}
      <div>
        <p className="font-mono-num mb-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink/52">
          Choose verification service
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {services.map((svc) => {
            const selected = svc.code === activeService.code;
            return (
              <button
                key={svc.code}
                type="button"
                aria-pressed={selected}
                onClick={() => selectService(svc.code)}
                className={cn(
                  "pressable flex flex-col justify-between rounded-2xl border p-3 text-left transition",
                  selected
                    ? "border-[#072d20] bg-[#072d20] text-white shadow-[0_12px_24px_-16px_rgba(7,45,32,0.85)]"
                    : "border-line bg-white text-ink hover:border-green/45"
                )}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-[13px] font-bold leading-snug">
                    {svc.shortName}
                  </span>
                  <span
                    className={cn(
                      "font-mono-num shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                      selected
                        ? "bg-emerald-400/20 text-[#86efac]"
                        : "bg-green/[0.08] text-green"
                    )}
                  >
                    {formatNaira(svc.price, { compact: true })}
                  </span>
                </div>
                <p
                  className={cn(
                    "mt-1.5 line-clamp-2 text-[11px] leading-snug",
                    selected ? "text-white/72" : "text-ink/55"
                  )}
                >
                  {svc.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Service Input Panel */}
      <div className="space-y-4 rounded-2xl border border-line bg-paper/55 p-4">
        <div>
          <p className="text-sm font-bold text-ink">{activeService.name}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink/60">
            {activeService.description}
          </p>
        </div>

        {activeService.requiresCompanyType && (
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink/70">Entity type</p>
            <div className="grid grid-cols-5 gap-1.5">
              {CAC_TYPES.map((type) => {
                const active = companyType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCompanyType(type)}
                    className={cn(
                      "pressable font-mono-num min-h-9 rounded-xl border text-xs font-semibold transition",
                      active
                        ? "border-green-deep bg-green-deep text-paper"
                        : "border-line bg-white text-ink/70 hover:border-green/40"
                    )}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="identity-input"
              className="text-xs font-semibold text-ink/75"
            >
              {activeService.inputLabel}
            </label>
            {activeService.code === "NIN_PHONE" && selfPhone && (
              <button
                type="button"
                onClick={() => setIdentifier(selfPhone)}
                className="font-mono-num text-[11px] font-semibold text-green hover:underline"
              >
                Use my phone ({selfPhone})
              </button>
            )}
          </div>
          <Input
            id="identity-input"
            mono
            value={identifier}
            inputMode={
              activeService.code === "VEHICLE_PLATE" ||
              activeService.code === "CAC_CHECK"
                ? "text"
                : "numeric"
            }
            maxLength={activeService.code === "CAC_CHECK" ? 16 : 12}
            placeholder={activeService.inputPlaceholder}
            onChange={(e) => {
              const raw = e.target.value;
              if (
                activeService.code === "NIN_VERIFY" ||
                activeService.code === "NIN_TIN" ||
                activeService.code === "BVN_VERIFY" ||
                activeService.code === "NIN_PHONE"
              ) {
                setIdentifier(raw.replace(/\D/g, "").slice(0, 11));
              } else {
                setIdentifier(raw.toUpperCase());
              }
            }}
          />
          <p className="mt-1.5 text-[11px] text-ink/52">{activeService.inputHint}</p>
        </div>

        {/* Mandatory NDPA Consent Checkbox */}
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-white p-3">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-ink/30 accent-green"
          />
          <span className="text-[11.5px] leading-relaxed text-ink/72">
            I confirm this lookup is for my own identity or with the explicit consent of
            the record holder (NDPA compliance). I understand lookup fees apply once
            the registry processes a valid query; unavailable registry errors are
            auto-refunded immediately.
          </span>
        </label>
      </div>

      {balance != null && (
        <div className="flex items-center justify-between rounded-xl border border-line bg-paper/85 px-3.5 py-2.5 text-xs">
          <span className="text-ink/60">Balance after lookup</span>
          <span
            className={
              balance < activeService.price
                ? "font-mono-num font-semibold text-danger tabular-nums"
                : "font-mono-num font-semibold text-ink/80 tabular-nums"
            }
          >
            {balance < activeService.price ? (
              <Link href="/wallet?action=fund" className="underline">
                Insufficient ({formatNaira(balance)}) · Fund wallet
              </Link>
            ) : (
              formatNaira(balance - activeService.price)
            )}
          </span>
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-danger/20 bg-danger/[0.06] px-3.5 py-2.5 text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      )}

      <Button
        variant="primary"
        size="lg"
        className="w-full"
        onClick={openConfirm}
        disabled={pending}
      >
        Verify &amp; Pay {formatNaira(activeService.price, { compact: true })}
      </Button>
    </div>
  ) : null;

  const sheet = activeService ? (
    <ConfirmPurchaseSheet
      open={open}
      onClose={() => {
        if (status !== "processing") setOpen(false);
      }}
      title={activeService.name}
      amount={activeService.price}
      balanceAfter={balance != null ? balance - activeService.price : null}
      rows={[
        { label: "Service", value: activeService.shortName },
        {
          label: activeService.inputLabel,
          value: activeService.requiresCompanyType
            ? `${companyType}-${identifier.trim()}`
            : identifier.trim(),
          mono: true,
        },
        { label: "Slip Export", value: "Instant PDF & PNG" },
      ]}
      pin={pin}
      onPinChange={setPin}
      onPinDeniedReset={() => {
        setPin("");
        setStatus("idle");
        setError(null);
      }}
      onConfirm={runVerification}
      pending={pending}
      status={status}
      trail={trail}
      error={error}
    />
  ) : null;

  return (
    <>
      <MobileOnly>
        <div className="space-y-4 px-4 pb-6 pt-4 sm:px-5">
          <MotionMobileHeader
            kicker="Identity · Prembly"
            title="NIN, BVN & Verification"
          />
          <Reveal delay={60}>
            <div className="space-y-4">
              {slipStudio}
              <Card className="p-4">{form}</Card>
            </div>
          </Reveal>
        </div>
      </MobileOnly>

      <DesktopOnly>
        <div className="px-7 py-6 xl:px-9">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.15em] text-green">
                Identity &amp; Registry Desk
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-[-0.03em] text-ink">
                NIN, BVN, TIN &amp; CAC Verification
              </h1>
              <p className="mt-1 text-sm text-ink/60">
                Instant government-registry lookups with official PDF &amp; PNG digital slips.
              </p>
            </div>
          </div>

          <Reveal delay={80}>
            <div className="grid items-start gap-6 xl:grid-cols-12">
              <Card className="p-6 xl:col-span-7">{form}</Card>
              <div className="space-y-4 xl:col-span-5">
                {slipStudio || (
                  <Card className="p-5">
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green">
                      Instant Slip Studio
                    </p>
                    <h2 className="mt-1.5 text-base font-bold text-ink">
                      Ready to generate your verified slip
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink/62">
                      Pick a verification channel on the left, confirm consent, and authorise
                      with your 4-digit PIN. Verified results appear right here ready to
                      download or share as a high-resolution <strong>PDF</strong> or{" "}
                      <strong>PNG</strong>.
                    </p>
                    <ul className="mt-4 space-y-2 border-t border-line pt-3.5 text-xs text-ink/70">
                      <li className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-green" />
                        Standard &amp; Premium Card layouts for NIN &amp; NIN-by-Phone
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-green" />
                        Instant FIRS TIN retrieval linked to NIN
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-green" />
                        CAC corporate status + registered directors report
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-green" />
                        Automatic wallet refund on unavailable registry errors
                      </li>
                    </ul>
                  </Card>
                )}
              </div>
            </div>
          </Reveal>
        </div>
      </DesktopOnly>
      {sheet}
    </>
  );
}
