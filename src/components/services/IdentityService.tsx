"use client";

import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { DesktopOnly, MobileOnly } from "@/components/layout/Responsive";
import { HeroEnter, Reveal } from "@/components/motion/Reveal";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SkeletonPage } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";
import {
  downloadIdentitySlip,
  shareIdentitySlip,
  type IdentitySlipData,
  type SlipTemplate,
} from "@/lib/identity-slip-export";
import { formatNaira } from "@/lib/money";
import { buildBarcodeWeights } from "@/lib/receipt-export";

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

const CAC_TYPES = [
  { code: "RC", label: "RC", hint: "Limited Co." },
  { code: "BN", label: "BN", hint: "Business Name" },
  { code: "IT", label: "IT", hint: "Trustees" },
  { code: "LP", label: "LP", hint: "Limited Part." },
  { code: "LLP", label: "LLP", hint: "LLP" },
] as const;

const SERVICE_META: Record<
  string,
  {
    registry: string;
    tint: string;
    activeTint: string;
    expectedLen?: number;
    previewTitle: string;
  }
> = {
  NIN_VERIFY: {
    registry: "NIMC",
    tint: "bg-emerald-50 text-[#0c6b43]",
    activeTint: "bg-emerald-400/20 text-[#86efac]",
    expectedLen: 11,
    previewTitle: "NIN Digital Slip",
  },
  NIN_PHONE: {
    registry: "NIMC",
    tint: "bg-teal-50 text-teal-700",
    activeTint: "bg-teal-400/20 text-teal-200",
    expectedLen: 11,
    previewTitle: "Phone → NIN Slip",
  },
  BVN_VERIFY: {
    registry: "NIBSS",
    tint: "bg-amber-50 text-amber-800",
    activeTint: "bg-amber-400/20 text-amber-200",
    expectedLen: 11,
    previewTitle: "BVN Registry Slip",
  },
  NIN_TIN: {
    registry: "FIRS / JTB",
    tint: "bg-sky-50 text-sky-700",
    activeTint: "bg-sky-400/20 text-sky-200",
    expectedLen: 11,
    previewTitle: "Tax ID (TIN) Report",
  },
  CAC_CHECK: {
    registry: "CAC",
    tint: "bg-violet-50 text-violet-700",
    activeTint: "bg-violet-400/20 text-violet-200",
    previewTitle: "Corporate KYB Dossier",
  },
  VEHICLE_PLATE: {
    registry: "FRSC",
    tint: "bg-slate-100 text-slate-700",
    activeTint: "bg-white/15 text-white",
    previewTitle: "Vehicle Plate Report",
  },
};

function ServiceChannelIcon({
  code,
  className,
}: {
  code: string;
  className?: string;
}) {
  const props = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: cn("h-[18px] w-[18px]", className),
    "aria-hidden": true as const,
  };

  switch (code) {
    case "NIN_VERIFY":
      return (
        <svg {...props}>
          <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" />
          <circle cx="8.5" cy="10.5" r="2.1" />
          <path d="M5.5 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4" />
          <path d="M14 9.5h4.5M14 13h3.2" />
        </svg>
      );
    case "NIN_PHONE":
      return (
        <svg {...props}>
          <rect x="5.5" y="2.5" width="11" height="19" rx="2.4" />
          <path d="M9.5 17.5h3" />
          <circle cx="17.5" cy="8.5" r="3.5" />
          <path d="m20 11 2 2" />
        </svg>
      );
    case "BVN_VERIFY":
      return (
        <svg {...props}>
          <path d="M12 3 4 7v5.5c0 4.6 3.3 7.7 8 8.8 4.7-1.1 8-4.2 8-8.8V7l-8-4Z" />
          <path d="m9.2 12.2 2 2 3.8-4.2" />
        </svg>
      );
    case "NIN_TIN":
      return (
        <svg {...props}>
          <path d="M5 3.5h10l4 4v13a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 20.5v-15A1.5 1.5 0 0 1 5.5 4Z" />
          <path d="M14.5 3.5v4h4M8 12.5h8M8 16h5.5" />
        </svg>
      );
    case "CAC_CHECK":
      return (
        <svg {...props}>
          <path d="M4 20.5h16" />
          <path d="M6 20.5V6.5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 6.5v14" />
          <path d="M9.5 9h1M13.5 9h1M9.5 12.5h1M13.5 12.5h1M10.5 20.5v-4h3v4" />
        </svg>
      );
    case "VEHICLE_PLATE":
    default:
      return (
        <svg {...props}>
          <path d="M5 14.5 6.8 9a2 2 0 0 1 1.9-1.4h6.6a2 2 0 0 1 1.9 1.4l1.8 5.5" />
          <rect x="3.5" y="14" width="17" height="4.5" rx="1.8" />
          <circle cx="7.5" cy="16.2" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="16.5" cy="16.2" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

function formatGroupedDigits(raw?: string, code?: string): string {
  if (!raw) return "—";
  const digits = raw.replace(/\D/g, "");
  if (code === "NIN_PHONE" && digits.length >= 4) {
    if (digits.length <= 4) return digits;
    if (digits.length <= 7) return `${digits.slice(0, 4)} ${digits.slice(4)}`;
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 11)}`;
  }
  if (digits.length === 11) {
    return `${digits.slice(0, 4)}  ${digits.slice(4, 7)}  ${digits.slice(7)}`;
  }
  if (digits.length > 7) {
    return `${digits.slice(0, 4)}  ${digits.slice(4, 7)}  ${digits.slice(7)}`;
  }
  if (digits.length > 4) {
    return `${digits.slice(0, 4)}  ${digits.slice(4)}`;
  }
  return raw;
}

function MicroBarcode({ seed, light = false }: { seed: string; light?: boolean }) {
  const weights = useMemo(() => buildBarcodeWeights(seed, 24), [seed]);
  return (
    <div className="flex h-6 items-end gap-[1.5px]" aria-hidden>
      {weights.map((w, i) => (
        <span
          key={i}
          className={cn(
            "h-full rounded-[0.5px]",
            light ? "bg-white/60" : "bg-[#07261a]/70"
          )}
          style={{ width: `${w * 1.4}px` }}
        />
      ))}
    </div>
  );
}

export default function IdentityService({
  selfPhone,
  initialCode,
}: {
  selfPhone?: string;
  initialCode?: string;
}) {
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const { runBlocking } = useBlockingLoader();
  const inputId = useId();
  const hintId = useId();
  const fieldErrorId = useId();
  const slipAnchorRef = useRef<HTMLDivElement | null>(null);

  const [services, setServices] = useState<IdentityCatalogItem[]>([]);
  const [configured, setConfigured] = useState(true);
  const [sandboxMode, setSandboxMode] = useState(false);
  const [selectedCode, setSelectedCode] = useState<string>("");
  const [identifier, setIdentifier] = useState("");
  const [touched, setTouched] = useState(false);
  const [companyType, setCompanyType] = useState<string>("RC");
  const [consent, setConsent] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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
  const activeMeta = activeService ? SERVICE_META[activeService.code] : undefined;

  function selectService(code: string) {
    setSelectedCode(code);
    setIdentifier("");
    setTouched(false);
    setError(null);
    setExportNote(null);
  }

  function validateIdentifierOnly(value: string, svc: IdentityCatalogItem | null): string | null {
    if (!svc) return "Select a verification service";
    const trimmed = value.trim();
    if (!trimmed) return `Enter ${svc.inputLabel.toLowerCase()}.`;

    if (
      svc.code === "NIN_VERIFY" ||
      svc.code === "NIN_TIN" ||
      svc.code === "BVN_VERIFY"
    ) {
      const digits = trimmed.replace(/\D/g, "");
      if (digits.length !== 11) {
        return `${svc.code === "BVN_VERIFY" ? "BVN" : "NIN"} must be exactly 11 digits (${digits.length}/11 entered).`;
      }
    } else if (svc.code === "NIN_PHONE") {
      const digits = trimmed.replace(/\D/g, "");
      if (!/^0[789][01]\d{8}$/.test(digits)) {
        return "Enter a valid 11-digit Nigerian phone number (e.g. 08031234567).";
      }
    } else if (svc.code === "CAC_CHECK") {
      const clean = trimmed
        .toUpperCase()
        .replace(/^(RC|BN|IT|LP|LLP)[\s-]*/i, "")
        .replace(/[^A-Z0-9]/g, "");
      if (clean.length < 3) return "Enter at least 3 digits of the RC/BN number.";
    } else if (svc.code === "VEHICLE_PLATE") {
      const plate = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (plate.length < 5) return "Enter a valid Nigerian plate number (e.g. KSF123AB).";
    }
    return null;
  }

  const fieldError = useMemo(() => {
    if (!touched) return null;
    return validateIdentifierOnly(identifier, activeService);
  }, [touched, identifier, activeService]);

  const inputValid = useMemo(() => {
    return validateIdentifierOnly(identifier, activeService) === null;
  }, [identifier, activeService]);

  const insufficient =
    balance != null && activeService != null && balance < activeService.price;

  async function pasteClipboard() {
    if (!activeService || typeof navigator === "undefined" || !navigator.clipboard?.readText) {
      return;
    }
    try {
      const raw = (await navigator.clipboard.readText()).trim();
      if (!raw) return;
      if (
        activeService.code === "NIN_VERIFY" ||
        activeService.code === "NIN_TIN" ||
        activeService.code === "BVN_VERIFY" ||
        activeService.code === "NIN_PHONE"
      ) {
        let digits = raw.replace(/\D/g, "");
        if (activeService.code === "NIN_PHONE" && digits.startsWith("234") && digits.length >= 13) {
          digits = `0${digits.slice(3, 13)}`;
        }
        setIdentifier(digits.slice(0, 11));
      } else {
        setIdentifier(raw.toUpperCase().slice(0, 16));
      }
      setTouched(true);
      setError(null);
    } catch {
      /* clipboard permission denied — ignore */
    }
  }

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      /* ignore */
    }
  }

  function openConfirm() {
    setTouched(true);
    const idErr = validateIdentifierOnly(identifier, activeService);
    if (idErr) {
      setError(idErr);
      return;
    }
    if (!consent) {
      setError("Confirm data-subject authorization before running this verification.");
      return;
    }
    if (insufficient) {
      setError("Insufficient wallet balance — fund your wallet to continue.");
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
        window.setTimeout(() => {
          slipAnchorRef.current?.scrollIntoView({
            behavior: prefersReduced ? "auto" : "smooth",
            block: "start",
          });
        }, 120);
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
        if (res.outcome === "shared") setExportNote("Slip file shared.");
        else if (res.outcome === "downloaded") {
          setExportNote(`Saved ${res.filename} — ready to share.`);
        }
      }
    } catch {
      setExportNote("Could not generate slip file. Please retry.");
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

  const expectedLen = activeMeta?.expectedLen;
  const digitCount = identifier.replace(/\D/g, "").length;
  const progressPct = expectedLen
    ? Math.min(100, Math.round((digitCount / expectedLen) * 100))
    : inputValid
      ? 100
      : 0;

  const isNinSlip =
    slipResult != null &&
    (slipResult.serviceCode === "NIN_VERIFY" || slipResult.serviceCode === "NIN_PHONE");

  const primaryCopyTarget = slipResult
    ? slipResult.record.tin
      ? { label: "TIN", value: slipResult.record.tin }
      : slipResult.record.nin
        ? { label: "NIN", value: slipResult.record.nin }
        : slipResult.record.bvn
          ? { label: "BVN", value: slipResult.record.bvn }
          : slipResult.record.rcNumber
            ? {
                label: "RC",
                value: `${slipResult.record.companyType || "RC"}${slipResult.record.rcNumber}`,
              }
            : null
    : null;

  /** Live dark-emerald slip & order preview card (matches BuyDataDesktop wallet-card rail). */
  const liveOrderPreview = activeService ? (
    <aside className="wallet-card sticky top-20 overflow-hidden rounded-[24px] p-5 text-white xl:p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-[#f2a63d]">
          {activeMeta?.registry || "Prembly"} · Live Preview
        </p>
        <span
          className={cn(
            "font-mono-num inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold",
            sandboxMode
              ? "border-amber-300/35 bg-amber-400/18 text-amber-200"
              : "border-emerald-400/28 bg-emerald-400/15 text-[#86efac]"
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              sandboxMode ? "bg-amber-300" : "bg-[#4ade80]"
            )}
          />
          {sandboxMode ? "Sandbox Test" : "Registry Live"}
        </span>
      </div>

      {/* Embossed Miniature Verification Card Preview */}
      <div className="mt-4 overflow-hidden rounded-[18px] border border-white/14 bg-gradient-to-br from-white/[0.13] via-white/[0.06] to-transparent p-4 backdrop-blur-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-white/14 text-[#86efac]">
              <ServiceChannelIcon code={activeService.code} className="h-4 w-4" />
            </span>
            <div>
              <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#f2b84b]">
                DataGrid Verified Slip
              </p>
              <p className="text-[13px] font-bold leading-tight text-white">
                {activeMeta?.previewTitle || activeService.shortName}
              </p>
            </div>
          </div>
          <span className="font-mono-num rounded-md border border-white/16 bg-white/10 px-2 py-0.5 text-[9.5px] font-semibold text-white/85">
            PDF · PNG
          </span>
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-[#041b12]/55 px-3.5 py-2.5">
          <p className="font-mono-num text-[9px] uppercase tracking-[0.14em] text-white/50">
            {activeService.inputLabel}
          </p>
          <p className="font-mono-num mt-1 truncate text-[17px] font-bold tracking-[0.08em] text-white">
            {identifier.trim()
              ? activeService.requiresCompanyType
                ? `${companyType}-${identifier.trim()}`
                : formatGroupedDigits(identifier.trim(), activeService.code)
              : activeService.requiresCompanyType
                ? `${companyType}-${activeService.inputPlaceholder}`
                : formatGroupedDigits(activeService.inputPlaceholder, activeService.code)}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="font-mono-num text-[10px] text-white/58">
            {activeService.supportsPremiumSlip
              ? "Premium Card + Full Report"
              : "Official Registry Report"}
          </span>
          <MicroBarcode seed={`${activeService.code}:${identifier || "DG"}`} light />
        </div>
      </div>

      {/* Pricing & Balance Breakdown */}
      <div className="mt-5">
        <p className="font-mono-num text-[10px] uppercase tracking-wider text-white/55">
          Verification Fee
        </p>
        <p className="font-num mt-1 text-[34px] font-bold leading-none tracking-[-0.04em] text-white">
          {formatNaira(activeService.price)}
        </p>
      </div>

      <dl className="mt-4 divide-y divide-white/10 border-y border-white/10 text-xs">
        <div className="flex items-center justify-between py-2.5">
          <dt className="text-white/60">Channel</dt>
          <dd className="font-semibold text-white">{activeService.shortName}</dd>
        </div>
        {balance != null && (
          <>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-white/60">Wallet balance</dt>
              <dd className="font-num font-semibold text-white">
                {formatNaira(balance)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-white/60">Balance after</dt>
              <dd
                className={
                  insufficient
                    ? "font-num font-semibold text-[#ff9b9e]"
                    : "font-num font-semibold text-[#86efac]"
                }
              >
                {insufficient
                  ? "Insufficient funds"
                  : formatNaira(Math.max(0, balance - activeService.price))}
              </dd>
            </div>
          </>
        )}
      </dl>

      <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2.5 text-[11px] leading-snug text-white/75">
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#86efac"
          strokeWidth="2"
          className="shrink-0"
          aria-hidden
        >
          <path d="M12 3 4 7v5.5c0 4.6 3.3 7.7 8 8.8 4.7-1.1 8-4.2 8-8.8V7l-8-4Z" />
          <path d="m9.2 12.2 2 2 3.8-4.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>
          Auto-refunds instantly if the registry is offline. NDPA consent-logged.
        </span>
      </div>
    </aside>
  ) : null;

  /** Post-verification Slip Studio (True-to-life ID Card + Full Report + Image/PDF Export). */
  const slipStudio = (
    <AnimatePresence mode="wait">
      {slipResult && (
        <motion.section
          key={slipResult.orderRef}
          ref={slipAnchorRef}
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-4"
        >
          <div className="overflow-hidden rounded-[24px] border border-green/25 bg-white shadow-[0_24px_56px_-32px_rgba(7,45,32,0.34)]">
            {/* Top Verified Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/[0.07] bg-[#f7f6f1] px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "grid h-7 w-7 place-items-center rounded-full",
                    slipResult.verified
                      ? "bg-green/12 text-green"
                      : "bg-danger/12 text-danger"
                  )}
                >
                  {slipResult.verified ? (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="m5 12 4.5 4.5L19 7" />
                    </svg>
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  )}
                </span>
                <div>
                  <p className="text-xs font-bold leading-tight text-ink">
                    {slipResult.verified ? "Verification Complete" : "Record Not Found"}
                  </p>
                  <p className="font-mono-num text-[10px] text-ink/52">
                    {slipResult.orderRef}
                    {slipResult.sandboxMode ? " · Sandbox Test" : ""}
                  </p>
                </div>
              </div>

              {slipResult.verified && isNinSlip && (
                <div
                  role="tablist"
                  aria-label="Slip layout"
                  className="inline-flex rounded-xl border border-ink/[0.09] bg-white p-0.5 shadow-2xs"
                >
                  {(
                    [
                      ["premium", "ID Card"],
                      ["standard", "Full Slip"],
                    ] as const
                  ).map(([tpl, label]) => (
                    <button
                      key={tpl}
                      type="button"
                      role="tab"
                      aria-selected={slipTemplate === tpl}
                      onClick={() => setSlipTemplate(tpl)}
                      className={cn(
                        "rounded-[9px] px-3 py-1 text-[11.5px] font-semibold transition",
                        slipTemplate === tpl
                          ? "bg-[#06261a] text-white shadow-2xs"
                          : "text-ink/60 hover:text-ink"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              {slipResult.verified ? (
                <>
                  {/* Interactive Visual Card (Premium NIN Card OR Dossier Hero) */}
                  {isNinSlip && slipTemplate === "premium" ? (
                    <article className="relative overflow-hidden rounded-[20px] border border-[#0b3e2b]/20 bg-white shadow-[0_18px_38px_-24px_rgba(7,45,32,0.4)]">
                      {/* Forest-emerald header */}
                      <div className="relative bg-gradient-to-r from-[#05261a] via-[#0d4a33] to-[#167a50] px-4 py-3.5 text-white">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="font-mono-num text-[9px] font-semibold uppercase tracking-[0.16em] text-[#f2b84b]">
                              Federal Republic of Nigeria · Digital Slip
                            </p>
                            <p className="mt-0.5 text-[15px] font-bold tracking-[-0.02em] text-white">
                              National Identification Number
                            </p>
                          </div>
                          <span className="font-mono-num rounded-full border border-emerald-300/35 bg-emerald-400/18 px-2.5 py-0.5 text-[9.5px] font-bold text-emerald-100">
                            {slipResult.sandboxMode ? "SANDBOX" : "VERIFIED"}
                          </span>
                        </div>
                      </div>
                      <div className="h-[3px] bg-gradient-to-r from-[#d49430] via-[#f2b84b] to-[#d49430]" />

                      <div className="space-y-3.5 p-4">
                        <div className="flex items-start gap-3.5">
                          <div className="h-[104px] w-[86px] shrink-0 overflow-hidden rounded-xl border border-ink/12 bg-[#edf2ef]">
                            {slipResult.record.photoDataUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={slipResult.record.photoDataUrl}
                                alt="Verified portrait"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="grid h-full w-full place-items-center text-xl font-bold text-[#0b3b28]">
                                {(slipResult.subjectName || "ID").slice(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-2">
                            <div>
                              <p className="font-mono-num text-[9px] font-semibold uppercase tracking-wider text-ink/45">
                                Surname
                              </p>
                              <p className="truncate text-[16px] font-bold uppercase tracking-[-0.015em] text-[#062318]">
                                {slipResult.record.surname || "—"}
                              </p>
                            </div>
                            <div>
                              <p className="font-mono-num text-[9px] font-semibold uppercase tracking-wider text-ink/45">
                                Given Names
                              </p>
                              <p className="truncate text-[13px] font-semibold uppercase text-ink">
                                {[slipResult.record.firstName, slipResult.record.middleName]
                                  .filter(Boolean)
                                  .join(" ") || "—"}
                              </p>
                            </div>
                            <div className="grid grid-cols-2 gap-2 pt-0.5">
                              <div>
                                <p className="font-mono-num text-[9px] uppercase tracking-wider text-ink/45">
                                  DOB
                                </p>
                                <p className="font-mono-num text-[11.5px] font-semibold text-ink">
                                  {slipResult.record.dateOfBirth || "—"}
                                </p>
                              </div>
                              <div>
                                <p className="font-mono-num text-[9px] uppercase tracking-wider text-ink/45">
                                  Gender
                                </p>
                                <p className="font-mono-num text-[11.5px] font-semibold text-ink">
                                  {slipResult.record.gender || "—"}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Highlighted NIN Vault */}
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-green/20 bg-[#f4f8f5] px-3.5 py-2.5">
                          <div>
                            <p className="font-mono-num text-[9px] font-bold uppercase tracking-[0.14em] text-green">
                              National Identification Number (NIN)
                            </p>
                            <p className="font-mono-num mt-0.5 text-[20px] font-bold tracking-[0.09em] text-[#062318]">
                              {formatGroupedDigits(slipResult.record.nin, "NIN_VERIFY")}
                            </p>
                          </div>
                          {slipResult.record.nin && (
                            <button
                              type="button"
                              onClick={() => copyValue("nin", slipResult.record.nin!)}
                              className="pressable font-mono-num rounded-lg border border-green/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-green transition hover:bg-green/[0.07]"
                            >
                              {copiedKey === "nin" ? "Copied ✓" : "Copy"}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="font-mono-num text-[10px] text-ink/48">
                            {slipResult.record.phone || slipResult.orderRef}
                          </span>
                          <MicroBarcode seed={slipResult.reference || slipResult.orderRef} />
                        </div>
                      </div>
                    </article>
                  ) : (
                    <>
                      {/* Standard Detailed Dossier View */}
                      <div className="flex flex-col gap-3.5 rounded-2xl border border-ink/[0.08] bg-gradient-to-br from-[#06271b] to-[#0e4832] p-4 text-white sm:flex-row sm:items-center">
                        {slipResult.record.photoDataUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={slipResult.record.photoDataUrl}
                            alt="Verified portrait"
                            className="h-24 w-20 shrink-0 rounded-xl border border-white/20 object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-[0.15em] text-[#f2b84b]">
                            {slipResult.serviceName}
                          </p>
                          <p className="truncate text-lg font-bold tracking-[-0.02em] text-white">
                            {slipResult.subjectName || "Verified Record"}
                          </p>
                          {primaryCopyTarget && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <span className="font-mono-num rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-bold tracking-wider text-[#86efac]">
                                {primaryCopyTarget.label}: {primaryCopyTarget.value}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  copyValue(primaryCopyTarget.label, primaryCopyTarget.value)
                                }
                                className="pressable font-mono-num rounded-lg border border-white/18 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/18"
                              >
                                {copiedKey === primaryCopyTarget.label ? "Copied ✓" : "Copy"}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {slipResult.record.fields.length > 0 && (
                        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {slipResult.record.fields.map((f) => (
                            <div
                              key={`${f.label}-${f.value}`}
                              className="rounded-xl border border-ink/[0.07] bg-[#f8f7f3] px-3 py-2"
                            >
                              <dt className="font-mono-num text-[9.5px] font-semibold uppercase tracking-wider text-ink/46">
                                {f.label}
                              </dt>
                              <dd className="mt-0.5 break-words text-[12.5px] font-semibold text-ink">
                                {f.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}

                      {slipResult.record.directors &&
                        slipResult.record.directors.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                              Registered Officers ({slipResult.record.directors.length})
                            </p>
                            <ul className="divide-y divide-ink/[0.06] overflow-hidden rounded-xl border border-ink/[0.08] bg-white">
                              {slipResult.record.directors.map((d, idx) => (
                                <li
                                  key={`${d.name}-${idx}`}
                                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-ink">
                                      {d.name}
                                    </p>
                                    {d.address && (
                                      <p className="truncate text-[11px] text-ink/52">
                                        {d.address}
                                      </p>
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
                    </>
                  )}

                  {/* Image & PDF Export / Share Dock (zero plain-text sharing) */}
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        size="md"
                        variant="primary"
                        onClick={() => handleExport("download", "pdf")}
                        disabled={Boolean(exportBusy)}
                      >
                        {exportBusy === "download-pdf" ? "Building PDF…" : "Download PDF"}
                      </Button>
                      <Button
                        size="md"
                        variant="secondary"
                        onClick={() => handleExport("download", "image")}
                        disabled={Boolean(exportBusy)}
                      >
                        {exportBusy === "download-image" ? "Saving PNG…" : "Save PNG"}
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleExport("share", "image")}
                        disabled={Boolean(exportBusy)}
                      >
                        {exportBusy === "share-image" ? "Preparing…" : "Share as Image"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleExport("share", "pdf")}
                        disabled={Boolean(exportBusy)}
                      >
                        {exportBusy === "share-pdf" ? "Preparing…" : "Share as PDF"}
                      </Button>
                    </div>
                  </div>

                  {exportNote && (
                    <p
                      className="rounded-xl bg-green/[0.08] px-3 py-2 text-xs font-medium text-green"
                      role="status"
                    >
                      {exportNote}
                    </p>
                  )}
                </>
              ) : (
                <p className="rounded-xl border border-danger/20 bg-danger/[0.06] px-3.5 py-3 text-sm text-danger">
                  No matching record was returned by the registry for that identifier. Double-check
                  your input before running another check.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/[0.07] pt-3 text-[11px] text-ink/52">
                <span>
                  NDPA privacy: Full biodata isn&apos;t stored permanently — save your PDF/PNG now.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSlipResult(null);
                    setIdentifier("");
                    setTouched(false);
                    setConsent(false);
                  }}
                  className="font-mono-num font-semibold text-green hover:underline"
                >
                  New verification →
                </button>
              </div>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );

  const formBody = activeService ? (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        openConfirm();
      }}
    >
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/[0.07] pb-3.5">
        <div>
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-green">
            Official Registry Desk
          </p>
          <h2 className="mt-0.5 text-[16px] font-bold tracking-[-0.02em] text-ink sm:text-lg">
            Choose a verification check
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          {sandboxMode && (
            <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              SANDBOX
            </span>
          )}
          {balance != null && (
            <Link
              href="/wallet?action=fund"
              className={cn(
                "font-mono-num inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition",
                insufficient
                  ? "border-danger/30 bg-danger/[0.07] text-danger"
                  : "border-ink/10 bg-[#f6f5f0] text-ink/75 hover:border-green/35"
              )}
            >
              <span>Bal: {formatNaira(balance, { compact: true })}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Tactile Radio Choice Cards (accessible native radios + non-color check indicator) */}
      <fieldset>
        <legend className="sr-only">Identity verification service</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5">
          {services.map((svc) => {
            const selected = svc.code === activeService.code;
            const meta = SERVICE_META[svc.code];
            return (
              <label
                key={svc.code}
                className={cn(
                  "pressable relative flex cursor-pointer flex-col justify-between rounded-[18px] border-2 p-3 transition-colors sm:p-3.5",
                  selected
                    ? "border-[#0b4730] bg-gradient-to-br from-[#0e4430] to-[#062419] text-white shadow-[0_14px_26px_-18px_rgba(6,36,25,0.85)]"
                    : "border-ink/[0.07] bg-white text-ink hover:border-green/35 hover:bg-[#fbfaf7]"
                )}
              >
                <input
                  type="radio"
                  name="identity-service"
                  value={svc.code}
                  checked={selected}
                  onChange={() => selectService(svc.code)}
                  className="sr-only"
                />
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={cn(
                      "grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors",
                      selected
                        ? meta?.activeTint || "bg-white/15 text-[#86efac]"
                        : meta?.tint || "bg-emerald-50 text-green"
                    )}
                  >
                    <ServiceChannelIcon code={svc.code} />
                  </span>
                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={cn(
                        "font-mono-num rounded-full px-2 py-0.5 text-[10.5px] font-bold",
                        selected
                          ? "bg-white/14 text-[#86efac]"
                          : "bg-[#f3f2ec] text-ink"
                      )}
                    >
                      {formatNaira(svc.price, { compact: true })}
                    </span>
                    {selected && (
                      <span
                        className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#4ade80] text-[#052318]"
                        aria-hidden
                      >
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m5 12 4.5 4.5L19 7" />
                        </svg>
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3">
                  <p className="text-[13px] font-bold leading-snug tracking-[-0.015em]">
                    {svc.shortName}
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 line-clamp-2 text-[11px] leading-snug",
                      selected ? "text-white/70" : "text-ink/52"
                    )}
                  >
                    {svc.tagline}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Dynamic Smart Input Surface */}
      <div className="space-y-4 rounded-[20px] border border-ink/[0.08] bg-[#f8f7f2] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono-num rounded-md bg-green/10 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-green">
                {activeMeta?.registry || "Registry"}
              </span>
              <h3 className="text-[14.5px] font-bold text-ink">{activeService.name}</h3>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink/58">
              {activeService.description}
            </p>
          </div>
        </div>

        {/* CAC Entity Type Radio Chips */}
        {activeService.requiresCompanyType && (
          <fieldset>
            <legend className="mb-1.5 text-xs font-semibold text-ink/75">
              Registration prefix
            </legend>
            <div className="grid grid-cols-5 gap-1.5">
              {CAC_TYPES.map((t) => {
                const active = companyType === t.code;
                return (
                  <label
                    key={t.code}
                    className={cn(
                      "pressable flex min-h-10 cursor-pointer flex-col items-center justify-center rounded-xl border-2 px-1 py-1 text-center transition-colors",
                      active
                        ? "border-[#0b4730] bg-[#072d20] text-white"
                        : "border-ink/[0.08] bg-white text-ink/75 hover:border-green/35"
                    )}
                  >
                    <input
                      type="radio"
                      name="cac-entity-type"
                      value={t.code}
                      checked={active}
                      onChange={() => setCompanyType(t.code)}
                      className="sr-only"
                    />
                    <span className="font-mono-num text-xs font-bold leading-none">
                      {t.label}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 hidden truncate text-[9px] sm:block",
                        active ? "text-white/70" : "text-ink/45"
                      )}
                    >
                      {t.hint}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        {/* Format Hint ABOVE input (never covered by mobile keyboard) */}
        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={inputId} className="text-xs font-semibold text-ink/80">
              {activeService.inputLabel}
            </label>
            <div className="flex items-center gap-2">
              {activeService.code === "NIN_PHONE" && selfPhone && (
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier(selfPhone);
                    setTouched(true);
                    setError(null);
                  }}
                  className="font-mono-num text-[11px] font-semibold text-green hover:underline"
                >
                  Use my number
                </button>
              )}
              {expectedLen && (
                <span
                  className={cn(
                    "font-mono-num text-[11px] font-semibold tabular-nums",
                    inputValid ? "text-green" : "text-ink/45"
                  )}
                >
                  {digitCount}/{expectedLen} {inputValid ? "✓" : "digits"}
                </span>
              )}
            </div>
          </div>

          <p id={hintId} className="mb-2 text-[11px] text-ink/52">
            {activeService.inputHint}
          </p>

          <div
            className={cn(
              "flex items-center gap-2 rounded-2xl border-2 bg-white px-3.5 transition-colors focus-within:border-green",
              fieldError
                ? "border-danger/70 bg-danger/[0.02]"
                : inputValid
                  ? "border-green/55"
                  : "border-ink/[0.1]"
            )}
          >
            {activeService.requiresCompanyType && (
              <span className="font-mono-num shrink-0 rounded-lg bg-[#f3f2ec] px-2 py-1 text-xs font-bold text-ink/75">
                {companyType}
              </span>
            )}
            <input
              id={inputId}
              type="text"
              value={identifier}
              inputMode={
                activeService.code === "VEHICLE_PLATE" ||
                activeService.code === "CAC_CHECK"
                  ? "text"
                  : "numeric"
              }
              autoComplete="off"
              spellCheck={false}
              maxLength={activeService.code === "CAC_CHECK" ? 16 : 12}
              placeholder={activeService.inputPlaceholder}
              aria-invalid={fieldError ? "true" : "false"}
              aria-describedby={fieldError ? `${hintId} ${fieldErrorId}` : hintId}
              onBlur={() => setTouched(true)}
              onChange={(e) => {
                const raw = e.target.value;
                setError(null);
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
              className="font-mono-num h-12 w-full min-w-0 bg-transparent text-[16px] font-semibold tracking-[0.06em] text-ink outline-none placeholder:font-normal placeholder:tracking-normal placeholder:text-ink/32"
            />
            {identifier ? (
              <button
                type="button"
                onClick={() => {
                  setIdentifier("");
                  setError(null);
                }}
                aria-label="Clear input"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink/[0.06] text-ink/55 transition hover:bg-ink/12 hover:text-ink"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                onClick={pasteClipboard}
                className="pressable font-mono-num shrink-0 rounded-lg border border-ink/10 bg-[#f6f5f0] px-2.5 py-1 text-[11px] font-semibold text-ink/70 transition hover:border-green/35 hover:text-green"
              >
                Paste
              </button>
            )}
          </div>

          {/* Live Digit Progress Bar + Grouped Readback */}
          {expectedLen && (
            <div className="mt-2 space-y-1.5">
              <div className="h-1 overflow-hidden rounded-full bg-ink/[0.08]">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-200",
                    inputValid ? "bg-green" : "bg-[#0e4430]/55"
                  )}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              {identifier.length > 0 && (
                <p className="font-mono-num text-[11px] text-ink/55">
                  Formatted:{" "}
                  <strong className="text-ink">
                    {formatGroupedDigits(identifier, activeService.code)}
                  </strong>
                </p>
              )}
            </div>
          )}

          {fieldError && (
            <p
              id={fieldErrorId}
              className="mt-2 flex items-center gap-1.5 text-xs font-medium text-danger"
            >
              <span aria-hidden>●</span>
              <span>{fieldError}</span>
            </p>
          )}
        </div>

        {/* Modern Consent Toggle Card */}
        <label
          className={cn(
            "flex cursor-pointer items-start gap-3 rounded-2xl border-2 bg-white p-3.5 transition-colors",
            consent ? "border-green/45 bg-green/[0.025]" : "border-ink/[0.08]"
          )}
        >
          <span className="relative mt-0.5 inline-flex shrink-0 items-center">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
                setError(null);
              }}
              className="peer sr-only"
            />
            <span className="h-5 w-9 rounded-full bg-ink/18 transition-colors peer-checked:bg-green peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-green" />
            <span className="pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-4" />
          </span>
          <span className="text-[11.5px] leading-relaxed text-ink/72">
            <strong className="font-semibold text-ink">
              Subject consent confirmed (NDPA).
            </strong>{" "}
            I am verifying my own record or have the holder&apos;s explicit permission.
            Registry downtime auto-refunds immediately.
          </span>
        </label>
      </div>

      {/* Compact Mobile Balance / Fee Summary */}
      <div className="flex items-center justify-between rounded-2xl border border-ink/[0.08] bg-white px-4 py-3 text-xs lg:hidden">
        <div>
          <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-ink/48">
            Total Lookup Fee
          </p>
          <p className="font-num mt-0.5 text-base font-bold text-ink">
            {formatNaira(activeService.price)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-ink/48">
            After Debit
          </p>
          {insufficient ? (
            <Link
              href="/wallet?action=fund"
              className="mt-0.5 inline-block font-semibold text-danger underline"
            >
              Fund wallet →
            </Link>
          ) : (
            <p className="font-mono-num mt-0.5 font-semibold text-green">
              {balance != null
                ? formatNaira(Math.max(0, balance - activeService.price))
                : "—"}
            </p>
          )}
        </div>
      </div>

      {error && (
        <p
          className="rounded-xl border border-danger/25 bg-danger/[0.06] px-3.5 py-2.5 text-xs font-medium text-danger"
          role="alert"
        >
          {error}
        </p>
      )}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="w-full"
        disabled={pending}
      >
        Verify &amp; Pay {formatNaira(activeService.price, { compact: true })}
      </Button>
    </form>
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
            : formatGroupedDigits(identifier.trim(), activeService.code),
          mono: true,
        },
        {
          label: "Slip Output",
          value: activeService.supportsPremiumSlip
            ? "Premium Card + Full PDF/PNG"
            : "Official PDF & PNG Report",
        },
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
          <div>
            <HeroEnter delay={0}>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green">
                Identity · Prembly
              </p>
            </HeroEnter>
            <HeroEnter delay={40}>
              <h1 className="mt-0.5 text-[24px] font-bold leading-tight tracking-[-0.03em] text-ink">
                NIN, BVN &amp; Verification
              </h1>
            </HeroEnter>
          </div>

          <Reveal delay={70}>
            <div className="space-y-4">
              {slipStudio}
              <div className="app-card p-4 sm:p-5">{formBody}</div>
            </div>
          </Reveal>
        </div>
      </MobileOnly>

      <DesktopOnly>
        <div className="px-7 py-6 xl:px-9">
          <div className="grid max-w-6xl items-start gap-6 xl:grid-cols-12">
            <Reveal delay={60} className="xl:col-span-7">
              <Card className="p-6 xl:p-7">{formBody}</Card>
            </Reveal>

            <Reveal delay={110} className="xl:col-span-5">
              {slipResult ? slipStudio : liveOrderPreview}
            </Reveal>
          </div>
        </div>
      </DesktopOnly>
      {sheet}
    </>
  );
}
