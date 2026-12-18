"use client";

import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { IdentitySlipModal } from "@/components/services/IdentitySlipModal";
import {
  MobileCredentialDeck,
  type DeckPassVisual,
} from "@/components/services/MobileCredentialDeck";
import {
  SavedRetrievalsCard,
  type SavedRetrievalSummary,
} from "@/components/services/SavedRetrievalsCard";
import { DesktopOnly, MobileOnly } from "@/components/layout/Responsive";
import { Reveal } from "@/components/motion/Reveal";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { Card } from "@/components/ui/Card";
import { SkeletonPage } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";
import {
  downloadIdentitySlip,
  printIdentitySlip,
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
    savedToVault?: boolean;
    record: IdentitySlipData["record"];
  };
};

function makeClientAttemptKey(): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 14)
      : `${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 8)}`;
  return `idv_${Date.now()}_${rand}`;
}

const CAC_TYPES = ["RC", "BN", "IT", "LP", "LLP"] as const;

const SERVICE_META: Record<
  string,
  DeckPassVisual & {
    expectedLen?: number;
    desktopHeading: string;
    studioHeading: string;
  }
> = {
  NIN_VERIFY: {
    registry: "NIMC",
    expectedLen: 11,
    desktopHeading: "Verify National Identification Number",
    studioHeading: "Verified Premium Nigerian NIN Digital Slip Card",
    cardGradient:
      "radial-gradient(circle at 86% 18%, rgba(28,178,110,0.44), transparent 50%), linear-gradient(148deg, #0d4b34 0%, #072f21 56%, #041d14 100%)",
    accentPill: "text-[#86efac]",
    stripColor: "#168653",
    dotColor: "#168653",
  },
  NIN_PHONE: {
    registry: "NIMC",
    expectedLen: 11,
    desktopHeading: "Retrieve NIN via Phone Number",
    studioHeading: "Retrieved Nigerian NIN Digital Slip Card",
    cardGradient:
      "radial-gradient(circle at 86% 18%, rgba(20,184,166,0.40), transparent 50%), linear-gradient(148deg, #0c4842 0%, #072e2a 56%, #041c19 100%)",
    accentPill: "text-teal-200",
    stripColor: "#0f766e",
    dotColor: "#14b8a6",
  },
  BVN_VERIFY: {
    registry: "NIBSS",
    expectedLen: 11,
    desktopHeading: "Verify Bank Verification Number",
    studioHeading: "Verified Nigerian BVN Digital Slip",
    cardGradient:
      "radial-gradient(circle at 86% 18%, rgba(242,166,61,0.34), transparent 50%), linear-gradient(148deg, #0f432e 0%, #08291d 56%, #051b13 100%)",
    accentPill: "text-amber-200",
    stripColor: "#d9942a",
    dotColor: "#e6a844",
  },
  NIN_TIN: {
    registry: "FIRS",
    expectedLen: 11,
    desktopHeading: "Retrieve Tax Identification Number (TIN)",
    studioHeading: "Verified FIRS / JTB Tax Identification Slip",
    cardGradient:
      "radial-gradient(circle at 86% 18%, rgba(56,189,248,0.32), transparent 50%), linear-gradient(148deg, #0c3d46 0%, #072830 56%, #04191f 100%)",
    accentPill: "text-sky-200",
    stripColor: "#0284c7",
    dotColor: "#0ea5e9",
  },
  CAC_CHECK: {
    registry: "CAC",
    desktopHeading: "Verify Corporate Affairs (CAC) Entity",
    studioHeading: "Verified CAC Corporate Registration Dossier",
    cardGradient:
      "radial-gradient(circle at 86% 18%, rgba(167,139,250,0.30), transparent 50%), linear-gradient(148deg, #1b3b36 0%, #0d2724 56%, #061917 100%)",
    accentPill: "text-emerald-200",
    stripColor: "#6d28d9",
    dotColor: "#8b5cf6",
  },
  VEHICLE_PLATE: {
    registry: "FRSC",
    desktopHeading: "Verify FRSC Vehicle Plate Number",
    studioHeading: "Verified FRSC Vehicle Registration Slip",
    cardGradient:
      "radial-gradient(circle at 86% 18%, rgba(52,211,153,0.34), transparent 50%), linear-gradient(148deg, #163b2f 0%, #0b261d 56%, #051812 100%)",
    accentPill: "text-emerald-200",
    stripColor: "#334155",
    dotColor: "#475569",
  },
};

function formatGroupedDigits(raw?: string, code?: string): string {
  if (!raw) return "—";
  const digits = raw.replace(/\D/g, "");
  if (code === "NIN_PHONE" && digits.length >= 4) {
    if (digits.length <= 4) return digits;
    if (digits.length <= 7) return `${digits.slice(0, 4)} ${digits.slice(4)}`;
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 11)}`;
  }
  if (digits.length === 11) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  if (digits.length > 7) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  if (digits.length > 4) {
    return `${digits.slice(0, 4)} ${digits.slice(4)}`;
  }
  return raw;
}

function RegistrySealEmblem({ light = false, size = 34 }: { light?: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <circle
        cx="20"
        cy="20"
        r="17"
        stroke={light ? "rgba(255,255,255,0.28)" : "rgba(11,64,44,0.16)"}
        strokeWidth="1.2"
        strokeDasharray="3 2.2"
      />
      <path
        d="M20 7.5 11 11.5v7c0 5.5 3.8 9.7 9 11.2 5.2-1.5 9-5.7 9-11.2v-7L20 7.5Z"
        fill={light ? "rgba(255,255,255,0.12)" : "rgba(22,134,83,0.08)"}
        stroke={light ? "rgba(242,184,75,0.75)" : "rgba(22,134,83,0.42)"}
        strokeWidth="1.3"
      />
      <path
        d="m16.2 19.6 2.6 2.6 5.2-5.4"
        stroke={light ? "#86efac" : "#168653"}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MicroBarcode({
  seed,
  light = false,
  count = 28,
  heightClass = "h-7",
}: {
  seed: string;
  light?: boolean;
  count?: number;
  heightClass?: string;
}) {
  const weights = useMemo(() => buildBarcodeWeights(seed, count), [seed, count]);
  return (
    <div className={cn("flex items-end gap-[1.5px]", heightClass)} aria-hidden>
      {weights.map((w, i) => (
        <span
          key={i}
          className={cn(
            "h-full rounded-[0.5px]",
            light ? "bg-white/82" : "bg-[#10261d]/85"
          )}
          style={{ width: `${w * 1.45}px` }}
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
  const savedAnchorRef = useRef<HTMLDivElement | null>(null);
  const attemptKeyRef = useRef<string>("");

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

  // Verified result + slip export studio & native modal state
  const [slipResult, setSlipResult] = useState<IdentitySlipData | null>(null);
  const [slipTemplate, setSlipTemplate] = useState<SlipTemplate>("premium");
  const [slipModalOpen, setSlipModalOpen] = useState(false);
  const [modalFromVault, setModalFromVault] = useState(false);
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);

  // Persisted per-user Saved Retrievals history vault
  const [savedItems, setSavedItems] = useState<SavedRetrievalSummary[]>([]);
  const [openingSavedRef, setOpeningSavedRef] = useState<string | null>(null);
  const [savedError, setSavedError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/identity/catalog").then((r) => r.json()),
      fetch("/api/wallet").then((r) => r.json()),
      fetch("/api/identity/history")
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .catch(() => ({ items: [] })),
    ])
      .then(([cat, wallet, hist]) => {
        const list: IdentityCatalogItem[] = cat.services || [];
        setServices(list);
        setConfigured(cat.configured !== false);
        setSandboxMode(Boolean(cat.sandboxMode));
        const wanted = initialCode?.toUpperCase();
        const match = wanted ? list.find((item) => item.code === wanted) : null;
        if (match) setSelectedCode(match.code);
        else if (list[0]) setSelectedCode(list[0].code);
        if (wallet.balance != null) setBalance(Number(wallet.balance));
        if (Array.isArray(hist?.items)) setSavedItems(hist.items);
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
    if (code === selectedCode) return;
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
        return `${svc.code === "BVN_VERIFY" ? "BVN" : "NIN"} must be exactly 11 digits (${digits.length}/11).`;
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

  const inputValid = useMemo(
    () => validateIdentifierOnly(identifier, activeService) === null,
    [identifier, activeService]
  );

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
      /* ignore clipboard denial */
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
      setError("Confirm data-subject consent before verifying.");
      return;
    }
    if (insufficient) {
      setError("Insufficient wallet balance — fund your wallet to continue.");
      return;
    }
    // Mint a brand-new per-attempt idempotency key so re-verifying the exact same
    // NIN/BVN/TIN/CAC/Plate is never flagged as a duplicate, while accidental double-taps
    // inside the same PIN prompt remain safely deduplicated.
    attemptKeyRef.current = makeClientAttemptKey();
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

    const idempotencyKey = attemptKeyRef.current || makeClientAttemptKey();
    attemptKeyRef.current = idempotencyKey;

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
            idempotencyKey,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as VerifyResponse;

        if (!res.ok || !data.ok || !data.verification || !data.transaction) {
          setStatus("failed");
          setError(data.error || "Verification could not be completed");
          if (data.balance != null) setBalance(data.balance);
          // Rotate key after a failed/refunded attempt so the user can retry cleanly
          attemptKeyRef.current = makeClientAttemptKey();
          return;
        }

        if (data.balance != null) setBalance(data.balance);
        setTrail(data.transaction.statusTrail || []);
        setStatus("delivered");
        attemptKeyRef.current = "";

        const issuedAt = data.transaction.deliveredAt || new Date().toISOString();
        const nextSlip: IdentitySlipData = {
          orderRef: data.transaction.orderRef,
          reference: data.verification.reference,
          serviceCode: data.verification.serviceCode,
          serviceName: data.verification.serviceName,
          sandboxMode: data.verification.sandboxMode,
          verified: data.verification.verified,
          issuedAt,
          subjectName: data.verification.subjectName,
          record: data.verification.record,
        };
        setSlipResult(nextSlip);
        setSlipTemplate(data.verification.supportsPremiumSlip ? "premium" : "standard");
        setModalFromVault(false);

        if (data.verification.verified) {
          const summary: SavedRetrievalSummary = {
            id: data.transaction.orderRef,
            orderRef: data.transaction.orderRef,
            serviceCode: data.verification.serviceCode,
            serviceName: data.verification.serviceName,
            maskedIdentifier: data.transaction.maskedIdentifier,
            subjectName: data.verification.subjectName,
            reference: data.verification.reference,
            verified: true,
            sandboxMode: data.verification.sandboxMode,
            supportsPremium: data.verification.supportsPremiumSlip,
            amountPaid: data.transaction.amount,
            createdAt: issuedAt,
          };
          setSavedItems((prev) => [
            summary,
            ...prev.filter((item) => item.orderRef !== summary.orderRef),
          ]);
        }

        setOpen(false);
        router.refresh();

        // Mobile (<lg): present freshly paid retrieval inside the native top-layer Slip Modal
        // right after the PIN sheet finishes closing. Desktop keeps the split-studio live view.
        const isMobileViewport =
          typeof window !== "undefined" && window.innerWidth < 1024;
        if (isMobileViewport) {
          window.setTimeout(() => setSlipModalOpen(true), 120);
        } else {
          window.setTimeout(() => {
            slipAnchorRef.current?.scrollIntoView({
              behavior: prefersReduced ? "auto" : "smooth",
              block: "start",
            });
          }, 120);
        }
      });
    });
  }

  async function openSavedRetrieval(orderRef: string) {
    if (openingSavedRef) return;
    setOpeningSavedRef(orderRef);
    setSavedError(null);
    try {
      const res = await fetch(
        `/api/identity/history/${encodeURIComponent(orderRef)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.slip) {
        setSavedError(data?.error || "Could not open saved retrieval.");
        return;
      }
      const loaded = data.slip as IdentitySlipData;
      setSlipResult(loaded);
      setSlipTemplate(data.supportsPremium ? "premium" : "standard");
      setModalFromVault(true);
      setSlipModalOpen(true);
    } catch {
      setSavedError("Network error while opening saved slip.");
    } finally {
      setOpeningSavedRef(null);
    }
  }

  async function deleteSavedRetrieval(orderRef: string) {
    setSavedError(null);
    setSavedItems((prev) => prev.filter((item) => item.orderRef !== orderRef));
    try {
      await fetch(`/api/identity/history/${encodeURIComponent(orderRef)}`, {
        method: "DELETE",
      });
    } catch {
      /* ignore */
    }
  }

  async function handlePrintDesktop() {
    if (!slipResult || exportBusy) return;
    setExportBusy("print");
    setExportNote(null);
    try {
      const outcome = await printIdentitySlip(slipResult, slipTemplate);
      setExportNote(
        outcome === "printed"
          ? "Print dialog opened."
          : "Downloaded PDF slip for printing."
      );
    } catch {
      setExportNote("Could not prepare print slip. Try Download PDF.");
    } finally {
      setExportBusy(null);
    }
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
          setExportNote(`Saved ${res.filename} — ready to attach & share.`);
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

  if (!configured || services.length === 0 || !activeService) {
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
            NIN, BVN, TIN, and CAC verification channels will appear here once enabled.
          </p>
        </Card>
      </div>
    );
  }

  const expectedLen = activeMeta?.expectedLen;
  const digitCount = identifier.replace(/\D/g, "").length;
  const hasMatchingResult =
    slipResult != null && slipResult.serviceCode === activeService.code;
  const displaySlip = hasMatchingResult ? slipResult : null;
  const isNinChannel =
    activeService.code === "NIN_VERIFY" || activeService.code === "NIN_PHONE";

  const activeIdentifierPreview = identifier.trim()
    ? activeService.requiresCompanyType
      ? `${companyType} ${identifier.trim()}`
      : formatGroupedDigits(identifier.trim(), activeService.code)
    : activeService.requiresCompanyType
      ? `${companyType} ${activeService.inputPlaceholder}`
      : formatGroupedDigits(activeService.inputPlaceholder, activeService.code);

  const primaryCopyTarget = displaySlip?.verified
    ? displaySlip.record.tin
      ? { label: "TIN", value: displaySlip.record.tin }
      : displaySlip.record.nin
        ? { label: "NIN", value: displaySlip.record.nin }
        : displaySlip.record.bvn
          ? { label: "BVN", value: displaySlip.record.bvn }
          : displaySlip.record.rcNumber
            ? {
                label: "RC",
                value: `${displaySlip.record.companyType || "RC"}${displaySlip.record.rcNumber}`,
              }
            : null
    : null;

  /**
   * Option A Verification Form Card (shared aesthetic across Mobile & Desktop).
   * Clean white surface, top Paste pill, spacious monospace input with inline `11/11 ✓` pill,
   * NDPA consent toggle switch, and bold full-pill forest-emerald CTA.
   */
  const renderVerificationCard = (compact: boolean) => (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        openConfirm();
      }}
      className={cn(
        "rounded-[24px] border border-ink/[0.08] bg-white shadow-[0_14px_34px_-22px_rgba(6,28,20,0.22)]",
        compact ? "space-y-3.5 p-4 sm:p-5" : "space-y-5 p-6"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            className={cn(
              "font-bold tracking-[-0.02em] text-ink",
              compact ? "text-[16px] leading-snug" : "text-[19px] leading-tight"
            )}
          >
            {compact ? "Verification Card" : activeMeta?.desktopHeading || activeService.name}
          </h2>
          {!compact && (
            <p className="mt-1 text-xs leading-relaxed text-ink/55">
              {activeService.description}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {activeService.code === "NIN_PHONE" && selfPhone && (
            <button
              type="button"
              onClick={() => {
                setIdentifier(selfPhone);
                setTouched(true);
                setError(null);
              }}
              className="pressable rounded-full border border-green/25 bg-green/[0.07] px-2.5 py-1 text-[11px] font-semibold text-green transition hover:bg-green/12"
            >
              My line
            </button>
          )}
          <button
            type="button"
            onClick={pasteClipboard}
            className="pressable rounded-full border border-ink/[0.11] bg-[#f7f6f2] px-3 py-1 text-[11.5px] font-semibold text-ink/75 transition hover:border-green/40 hover:bg-white hover:text-green"
          >
            Paste
          </button>
        </div>
      </div>

      {/* CAC Entity Prefix Selector */}
      {activeService.requiresCompanyType && (
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-ink/60">
            Registration prefix
          </legend>
          <div className="grid grid-cols-5 gap-1.5">
            {CAC_TYPES.map((type) => {
              const active = companyType === type;
              return (
                <label
                  key={type}
                  className={cn(
                    "pressable flex h-9 cursor-pointer items-center justify-center rounded-xl border text-xs font-mono-num font-bold transition",
                    active
                      ? "border-[#083826] bg-[#083826] text-white"
                      : "border-ink/[0.1] bg-[#f8f7f3] text-ink/70 hover:border-green/40"
                  )}
                >
                  <input
                    type="radio"
                    name={`cac-prefix-${compact ? "m" : "d"}`}
                    value={type}
                    checked={active}
                    onChange={() => setCompanyType(type)}
                    className="sr-only"
                  />
                  {type}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Format Hint ABOVE Input (never blocked by mobile keyboard) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor={`${inputId}-${compact ? "m" : "d"}`}
            className="text-xs font-medium text-ink/62"
          >
            {activeService.inputLabel}
          </label>
          {sandboxMode && (
            <span className="font-mono-num rounded-full border border-amber-500/30 bg-amber-50 px-2 py-0.5 text-[9.5px] font-bold uppercase text-amber-800">
              Sandbox Test
            </span>
          )}
        </div>

        <p
          id={`${hintId}-${compact ? "m" : "d"}`}
          className="mb-2 text-[11px] text-ink/48"
        >
          {activeService.inputHint}
        </p>

        {/* Option A Crisp Monospace Input with Inline `11/11 ✓` Pill */}
        <div
          className={cn(
            "flex items-center gap-2 rounded-[15px] border bg-[#faf9f6] px-3.5 transition-colors focus-within:border-green focus-within:bg-white",
            fieldError
              ? "border-danger/70 bg-danger/[0.02]"
              : inputValid
                ? "border-green/55 bg-white"
                : "border-ink/[0.12]"
          )}
        >
          {activeService.requiresCompanyType && (
            <span className="font-mono-num shrink-0 rounded-md bg-ink/[0.06] px-2 py-0.5 text-xs font-bold text-ink/75">
              {companyType}
            </span>
          )}
          <input
            id={`${inputId}-${compact ? "m" : "d"}`}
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
            placeholder={
              activeService.requiresCompanyType
                ? activeService.inputPlaceholder
                : formatGroupedDigits(activeService.inputPlaceholder, activeService.code)
            }
            aria-invalid={fieldError ? "true" : "false"}
            aria-describedby={
              fieldError
                ? `${hintId}-${compact ? "m" : "d"} ${fieldErrorId}-${compact ? "m" : "d"}`
                : `${hintId}-${compact ? "m" : "d"}`
            }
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
            className="font-mono-num h-12 w-full min-w-0 bg-transparent text-[16px] font-semibold tracking-[0.06em] text-ink outline-none placeholder:font-normal placeholder:tracking-[0.04em] placeholder:text-ink/32"
          />

          {expectedLen ? (
            <span
              className={cn(
                "font-mono-num inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors",
                inputValid
                  ? "bg-green text-white shadow-[0_4px_10px_-4px_rgba(22,134,83,0.75)]"
                  : digitCount > 0
                    ? "bg-ink/[0.07] text-ink/70"
                    : "bg-ink/[0.045] text-ink/42"
              )}
            >
              <span>
                {digitCount}/{expectedLen}
              </span>
              {inputValid && <span aria-hidden>✓</span>}
            </span>
          ) : identifier ? (
            <button
              type="button"
              onClick={() => {
                setIdentifier("");
                setError(null);
              }}
              aria-label="Clear input"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink/[0.07] text-ink/55 hover:bg-ink/12 hover:text-ink"
            >
              ×
            </button>
          ) : null}
        </div>

        {fieldError && (
          <p
            id={`${fieldErrorId}-${compact ? "m" : "d"}`}
            className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-danger"
          >
            <span aria-hidden>●</span>
            <span>{fieldError}</span>
          </p>
        )}
      </div>

      {/* NDPA Consent Toggle Switch */}
      <label className="flex cursor-pointer items-center gap-3 py-0.5">
        <span className="relative inline-flex shrink-0 items-center">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              setError(null);
            }}
            className="peer sr-only"
          />
          <span className="h-[22px] w-10 rounded-full bg-ink/18 transition-colors peer-checked:bg-green peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-green" />
          <span className="pointer-events-none absolute left-[3px] top-[3px] h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-[18px]" />
        </span>
        <span className="text-[12.5px] leading-snug text-ink/78">
          <span className="font-semibold text-ink">Subject consent confirmed</span>{" "}
          <span className="text-ink/50">(NDPA · auto-refund if offline)</span>
        </span>
      </label>

      {error && (
        <p
          className="rounded-xl border border-danger/25 bg-danger/[0.06] px-3 py-2 text-xs font-medium text-danger"
          role="alert"
        >
          {error}
        </p>
      )}

      {/* Option A Bold Full-Pill Forest-Emerald CTA */}
      <button
        type="submit"
        disabled={pending}
        className="pressable flex h-[48px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#083826] via-[#0c4832] to-[#083826] px-5 text-[14px] font-bold text-white shadow-[0_14px_28px_-14px_rgba(7,45,32,0.85)] transition hover:brightness-110 disabled:opacity-60"
      >
        <span>
          {pending
            ? "Verifying…"
            : `Verify & Generate Slip · ${formatNaira(activeService.price, { compact: true })}`}
        </span>
      </button>

      {/* Subtle Balance Readout Footer */}
      {balance != null && (
        <div className="flex items-center justify-between pt-0.5 text-[11.5px] text-ink/55">
          <span>Wallet: {formatNaira(balance, { compact: true })}</span>
          {insufficient ? (
            <Link
              href="/wallet?action=fund"
              className="font-semibold text-danger underline"
            >
              Insufficient · Fund wallet →
            </Link>
          ) : (
            <span className="font-mono-num font-semibold text-green">
              After: {formatNaira(Math.max(0, balance - activeService.price), { compact: true })}
            </span>
          )}
        </div>
      )}
    </form>
  );

  /**
   * Option A Digital Slip Studio Card
   * - Before verification (Desktop right panel): crisp embossed Nigerian Digital Slip preview
   *   mirroring the active service & live typed digits, with `ID Card | Full Slip` & PDF/PNG buttons.
   * - After verification (Mobile & Desktop): real verified portrait, fields, copy button,
   *   `ID Card | Full Slip` switcher, and active Download PDF / Save PNG / Share Image / Share PDF buttons.
   */
  const renderSlipStudio = (opts: { alwaysShowPreview: boolean }) => {
    if (!opts.alwaysShowPreview && !slipResult) return null;

    const slip = displaySlip || slipResult;
    const isVerified = Boolean(slip?.verified);
    const showingPremiumCard =
      (slip
        ? slip.serviceCode === "NIN_VERIFY" || slip.serviceCode === "NIN_PHONE"
        : isNinChannel) && slipTemplate === "premium";

    return (
      <section
        ref={slipAnchorRef}
        className="rounded-[24px] border border-ink/[0.08] bg-white p-4 shadow-[0_14px_34px_-22px_rgba(6,28,20,0.22)] sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-bold tracking-[-0.02em] text-ink sm:text-[18px]">
            {slip
              ? SERVICE_META[slip.serviceCode]?.studioHeading || slip.serviceName
              : activeMeta?.studioHeading || "Digital Verification Slip"}
          </h2>
          {slip && (
            <span className="font-mono-num text-[10.5px] text-ink/48">
              {slip.orderRef}
            </span>
          )}
        </div>

        {/* Not-Found Notice */}
        {slip && !slip.verified ? (
          <div className="mt-4 rounded-2xl border border-danger/20 bg-danger/[0.05] p-4 text-sm text-danger">
            No matching record was returned by the registry for that identifier. Double-check
            your digits before running another lookup.
          </div>
        ) : (
          <div className="mt-4">
            <AnimatePresence mode="wait">
              {showingPremiumCard ? (
                /* ── Option A Light Embossed Nigerian Digital NIN Slip Card ── */
                <motion.article
                  key={`card-${slip?.orderRef || activeService.code}`}
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="relative overflow-hidden rounded-[20px] border border-ink/[0.11] bg-gradient-to-br from-[#ffffff] via-[#fafaf6] to-[#eff4f0] p-4 shadow-[0_16px_38px_-22px_rgba(7,45,32,0.28)] sm:p-5"
                >
                  {/* Subtle heraldic watermark in right background */}
                  <div
                    className="pointer-events-none absolute -right-4 top-1/2 -translate-y-1/2 opacity-[0.38]"
                    aria-hidden
                  >
                    <RegistrySealEmblem size={120} />
                  </div>

                  {/* Top subtle emerald-gold accent stripe */}
                  <div className="absolute inset-x-0 top-0 h-[3.5px] bg-gradient-to-r from-[#072d20] via-[#168653] to-[#e6a844]" />

                  <div className="relative z-10 flex items-start gap-4 pt-1">
                    {/* Portrait Frame */}
                    <div className="h-[108px] w-[88px] shrink-0 overflow-hidden rounded-[14px] border border-ink/[0.11] bg-[#eef2ef] sm:h-[118px] sm:w-[96px]">
                      {slip?.record.photoDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={slip.record.photoDataUrl}
                          alt="Verified identity portrait"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center text-[#0d4a33]/35">
                          <svg
                            width="34"
                            height="34"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            aria-hidden
                          >
                            <circle cx="12" cy="8.5" r="3.5" />
                            <path d="M5 19.5c1.6-3.3 4.2-4.8 7-4.8s5.4 1.5 7 4.8" strokeLinecap="round" />
                          </svg>
                          <span className="font-mono-num mt-1 text-[8.5px] font-semibold uppercase tracking-wider">
                            Portrait
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Biodata Right Columns */}
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div>
                        <p className="text-[10px] font-medium text-ink/48">Surname</p>
                        <p className="truncate text-[16px] font-bold uppercase tracking-[-0.015em] text-[#07241a]">
                          {slip?.record.surname || (isVerified ? "—" : "JOHNSON")}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] font-medium text-ink/48">Given Names</p>
                        <p className="truncate text-[13.5px] font-bold uppercase text-ink">
                          {slip
                            ? [slip.record.firstName, slip.record.middleName]
                                .filter(Boolean)
                                .join(" ") || "—"
                            : "CHIDERA ANITA"}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-0.5">
                        <div>
                          <p className="text-[10px] font-medium text-ink/48">DOB</p>
                          <p className="font-mono-num text-[12px] font-bold text-ink">
                            {slip?.record.dateOfBirth || "14 OCT 1996"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-ink/48">Gender</p>
                          <p className="font-mono-num text-[12px] font-bold text-ink">
                            {slip?.record.gender || "Female"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Prominent Grouped NIN Row */}
                  <div className="relative z-10 mt-4 pt-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/50">
                        NIN
                      </p>
                      {slip?.record.nin && (
                        <button
                          type="button"
                          onClick={() => copyValue("nin", slip.record.nin!)}
                          className="pressable font-mono-num rounded-md border border-green/25 bg-white/90 px-2 py-0.5 text-[10.5px] font-semibold text-green hover:bg-green/[0.08]"
                        >
                          {copiedKey === "nin" ? "Copied ✓" : "Copy NIN"}
                        </button>
                      )}
                    </div>
                    <p className="font-mono-num mt-0.5 text-[23px] font-bold tracking-[0.07em] text-[#07241a] sm:text-[26px]">
                      {slip?.record.nin
                        ? formatGroupedDigits(slip.record.nin, "NIN_VERIFY")
                        : activeIdentifierPreview}
                    </p>
                  </div>

                  {/* Barcode + VERIFIED Pill Footer */}
                  <div className="relative z-10 mt-3 flex items-end justify-between gap-3">
                    <MicroBarcode
                      seed={slip?.reference || slip?.orderRef || `${activeService.code}:${identifier || "DG"}`}
                      count={30}
                      heightClass="h-6 sm:h-7"
                    />
                    <span
                      className={cn(
                        "font-mono-num inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[10.5px] font-bold tracking-wider",
                        isVerified
                          ? "bg-green text-white shadow-[0_6px_14px_-6px_rgba(22,134,83,0.85)]"
                          : "border border-ink/12 bg-white/90 text-ink/60"
                      )}
                    >
                      <span aria-hidden>{isVerified ? "✓" : "○"}</span>
                      {isVerified
                        ? slip?.sandboxMode
                          ? "VERIFIED · TEST"
                          : "VERIFIED"
                        : "PREVIEW"}
                    </span>
                  </div>
                </motion.article>
              ) : (
                /* ── Full Slip / BVN / TIN / CAC / Plate Structured Dossier View ── */
                <motion.article
                  key={`dossier-${slip?.orderRef || activeService.code}`}
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-3.5"
                >
                  <div
                    className="relative overflow-hidden rounded-[20px] p-4 text-white shadow-[0_18px_38px_-22px_rgba(6,36,25,0.75)] sm:p-5"
                    style={{ background: activeMeta?.cardGradient }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-[#f2b84b]">
                          {slip?.serviceName || activeService.name} · {activeMeta?.registry}
                        </p>
                        <p className="mt-1 truncate text-[18px] font-bold tracking-[-0.02em] text-white">
                          {slip?.subjectName ||
                            (activeService.code === "CAC_CHECK"
                              ? "JE TRADING CO. LTD"
                              : activeService.code === "VEHICLE_PLATE"
                                ? "TOYOTA COROLLA · BLUE"
                                : "EKOM RONALD DONATIUS")}
                        </p>
                      </div>
                      <RegistrySealEmblem light size={36} />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono-num text-[20px] font-bold tracking-[0.07em] text-white">
                        {primaryCopyTarget
                          ? `${primaryCopyTarget.label} · ${primaryCopyTarget.value}`
                          : activeIdentifierPreview}
                      </p>
                      {primaryCopyTarget ? (
                        <button
                          type="button"
                          onClick={() =>
                            copyValue(primaryCopyTarget.label, primaryCopyTarget.value)
                          }
                          className="pressable font-mono-num rounded-full border border-white/22 bg-white/14 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/22"
                        >
                          {copiedKey === primaryCopyTarget.label ? "Copied ✓" : "Copy"}
                        </button>
                      ) : (
                        <span className="font-mono-num rounded-full border border-white/18 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-white/80">
                          PREVIEW
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-3">
                      <MicroBarcode
                        seed={slip?.reference || slip?.orderRef || `${activeService.code}:${identifier || "DG"}`}
                        light
                        count={26}
                        heightClass="h-5"
                      />
                      <span className="font-mono-num text-[10px] text-white/68">
                        {isVerified
                          ? slip?.sandboxMode
                            ? "VERIFIED · SANDBOX"
                            : "OFFICIAL REGISTRY"
                          : "PDF & PNG READY"}
                      </span>
                    </div>
                  </div>

                  {/* Verified Fields Grid */}
                  {slip?.record.fields && slip.record.fields.length > 0 && (
                    <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {slip.record.fields.map((f) => (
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

                  {/* CAC Officers List */}
                  {slip?.record.directors && slip.record.directors.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                        Registered Directors &amp; Officers ({slip.record.directors.length})
                      </p>
                      <ul className="divide-y divide-ink/[0.06] overflow-hidden rounded-xl border border-ink/[0.08] bg-white">
                        {slip.record.directors.map((d, idx) => (
                          <li
                            key={`${d.name}-${idx}`}
                            className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-ink">{d.name}</p>
                              {d.address && (
                                <p className="truncate text-[11px] text-ink/52">{d.address}</p>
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
                </motion.article>
              )}
            </AnimatePresence>

            {/* Centered `ID Card | Full Slip` Segmented Switcher (Option A signature detail) */}
            {(slip
              ? slip.serviceCode === "NIN_VERIFY" || slip.serviceCode === "NIN_PHONE"
              : isNinChannel) && (
              <div className="mt-4 flex justify-center">
                <div
                  role="tablist"
                  aria-label="Slip display format"
                  className="inline-flex rounded-xl border border-ink/[0.09] bg-[#f4f3ee] p-1"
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
                        "rounded-[9px] px-4 py-1.5 text-xs font-semibold transition",
                        slipTemplate === tpl
                          ? "bg-white text-ink shadow-[0_2px_8px_-4px_rgba(6,28,20,0.35)]"
                          : "text-ink/58 hover:text-ink"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Option A Clean Print / PDF / PNG / Share Action Strip (strictly image & PDF — zero plain text) */}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                disabled={!isVerified || Boolean(exportBusy)}
                onClick={handlePrintDesktop}
                className="pressable inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#083826] bg-[#083826] px-2.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <polyline points="6 9 6 2 18 2 18 9" />
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                  <rect x="6" y="14" width="12" height="8" />
                </svg>
                <span>{exportBusy === "print" ? "Print…" : "Print Slip"}</span>
              </button>

              <button
                type="button"
                disabled={!isVerified || Boolean(exportBusy)}
                onClick={() => handleExport("download", "pdf")}
                className="pressable inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink/[0.11] bg-white px-2.5 text-xs font-semibold text-ink transition hover:border-green/45 hover:text-green disabled:cursor-not-allowed disabled:opacity-45"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                </svg>
                <span>{exportBusy === "download-pdf" ? "PDF…" : "PDF"}</span>
              </button>

              <button
                type="button"
                disabled={!isVerified || Boolean(exportBusy)}
                onClick={() => handleExport("download", "image")}
                className="pressable inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink/[0.11] bg-white px-2.5 text-xs font-semibold text-ink transition hover:border-green/45 hover:text-green disabled:cursor-not-allowed disabled:opacity-45"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="3" y="4" width="18" height="16" rx="2.5" />
                  <circle cx="8.5" cy="9.5" r="1.5" />
                  <path d="m21 15-4.5-4.5L7 20" />
                </svg>
                <span>{exportBusy === "download-image" ? "PNG…" : "Save PNG"}</span>
              </button>

              <button
                type="button"
                disabled={!isVerified || Boolean(exportBusy)}
                onClick={() => handleExport("share", "image")}
                className="pressable inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink/[0.11] bg-white px-2.5 text-xs font-semibold text-ink transition hover:border-green/45 hover:text-green disabled:cursor-not-allowed disabled:opacity-45"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
                  <path d="m16 6-4-4-4 4M12 2v13" />
                </svg>
                <span>{exportBusy === "share-image" ? "Sharing…" : "Share"}</span>
              </button>
            </div>

            {isVerified && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink/52">
                <button
                  type="button"
                  disabled={Boolean(exportBusy)}
                  onClick={() => handleExport("share", "pdf")}
                  className="font-semibold text-green hover:underline disabled:opacity-50"
                >
                  {exportBusy === "share-pdf" ? "Preparing PDF…" : "Share as PDF file ↗"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSlipResult(null);
                    setIdentifier("");
                    setTouched(false);
                    setConsent(false);
                  }}
                  className="font-mono-num font-semibold text-ink/60 hover:text-ink"
                >
                  Clear &amp; start new →
                </button>
              </div>
            )}

            {exportNote && (
              <p
                className="mt-2.5 rounded-xl bg-green/[0.08] px-3 py-2 text-xs font-medium text-green"
                role="status"
              >
                {exportNote}
              </p>
            )}

            {!isVerified && (
              <p className="mt-3 text-center text-[11px] text-ink/46">
                Run a verification on the left to populate live registry details &amp; unlock PDF/PNG exports.
              </p>
            )}
          </div>
        )}
      </section>
    );
  };

  const sheet = (
    <ConfirmPurchaseSheet
      open={open}
      onClose={() => {
        if (status !== "processing") setOpen(false);
      }}
      title={activeService.name}
      amount={activeService.price}
      balanceAfter={balance != null ? balance - activeService.price : null}
      rows={[
        { label: "Pass", value: `${activeService.shortName} · ${activeMeta?.registry || "Prembly"}` },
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
  );

  return (
    <>
      {/* ── MOBILE (<lg): Option A Apple Wallet Stacked Credential Pass Deck ── */}
      <MobileOnly>
        <div className="space-y-4 px-4 pb-6 pt-3 sm:px-5">
          {/* True ISO ID-1 (1.586:1) Stacked Credential Deck with Physical Shuffle Animation */}
          <MobileCredentialDeck
            services={services}
            activeCode={activeService.code}
            visuals={SERVICE_META}
            activeIdentifierPreview={activeIdentifierPreview}
            sandboxMode={sandboxMode}
            savedCount={savedItems.length}
            onOpenSaved={() => {
              savedAnchorRef.current?.scrollIntoView({
                behavior: prefersReduced ? "auto" : "smooth",
                block: "start",
              });
            }}
            onSelect={selectService}
          />

          {/* Clean White Verification Card right underneath the Wallet Deck */}
          <Reveal delay={40}>{renderVerificationCard(true)}</Reveal>

          {/* Persisted Saved Retrievals History — reprint or re-save anytime for free */}
          <div ref={savedAnchorRef}>
            <Reveal delay={70}>
              <SavedRetrievalsCard
                items={savedItems}
                openingRef={openingSavedRef}
                onOpen={openSavedRetrieval}
                onDelete={deleteSavedRetrieval}
                error={savedError}
                compact
              />
            </Reveal>
          </div>
        </div>
      </MobileOnly>

      {/* ── DESKTOP (lg+): Option A 6-Pass Pill Bar + Split Verification & Slip Studio ── */}
      <DesktopOnly>
        <div className="px-7 py-6 xl:px-9">
          <div className="mx-auto max-w-6xl space-y-5">
            {/* Option A Horizontal 6-Pass Selector Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-ink/[0.08] bg-white px-4 py-3 shadow-[0_8px_24px_-18px_rgba(6,28,20,0.18)]">
              <div
                role="tablist"
                aria-label="Identity verification passes"
                className="flex flex-wrap items-center gap-2"
              >
                {services.map((svc) => {
                  const selected = svc.code === activeService.code;
                  return (
                    <button
                      key={svc.code}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => selectService(svc.code)}
                      className={cn(
                        "pressable inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition",
                        selected
                          ? "border-[#083826] bg-[#083826] text-white shadow-[0_8px_18px_-10px_rgba(8,56,38,0.8)]"
                          : "border-ink/[0.11] bg-white text-ink/78 hover:border-green/40 hover:text-ink"
                      )}
                    >
                      <span>{svc.shortName}</span>
                      <span
                        className={cn(
                          "font-mono-num text-[11px]",
                          selected ? "text-[#86efac]" : "text-ink/45"
                        )}
                      >
                        {formatNaira(svc.price, { compact: true })}
                      </span>
                    </button>
                  );
                })}
              </div>

              {sandboxMode && (
                <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-50 px-3 py-1 text-[10.5px] font-bold text-amber-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  SANDBOX MODE
                </span>
              )}
            </div>

            {/* Balanced 2-Column Split: Verification Card (Left) + Digital Slip Studio (Right) */}
            <div className="grid items-start gap-6 lg:grid-cols-12">
              <Reveal delay={40} className="lg:col-span-5">
                {renderVerificationCard(false)}
              </Reveal>
              <Reveal delay={90} className="lg:col-span-7">
                {renderSlipStudio({ alwaysShowPreview: true })}
              </Reveal>
            </div>

            {/* Persisted Saved Retrievals History Vault */}
            <Reveal delay={120}>
              <SavedRetrievalsCard
                items={savedItems}
                openingRef={openingSavedRef}
                onOpen={openSavedRetrieval}
                onDelete={deleteSavedRetrieval}
                error={savedError}
              />
            </Reveal>
          </div>
        </div>
      </DesktopOnly>

      {sheet}

      {/* Native top-layer Modal for freshly paid slips (mobile) & Saved Retrieval reprints */}
      <IdentitySlipModal
        open={slipModalOpen}
        slip={slipResult}
        template={slipTemplate}
        onTemplateChange={setSlipTemplate}
        fromVault={modalFromVault}
        onClose={() => setSlipModalOpen(false)}
      />
    </>
  );
}
