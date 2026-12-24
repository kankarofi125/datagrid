"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ConfirmPurchaseSheet } from "@/components/buy/ConfirmPurchaseSheet";
import { useEntrance } from "@/components/buy/useEntrance";
import { CheckoutUnavailable, PayBar, SummaryTile } from "@/components/services/CheckoutLayout";
import { formatGroupedDigits, IDENTITY_META } from "@/components/services/identity-meta";
import { IdentityPreview } from "@/components/services/IdentityPreview";
import { IdentitySlipModal } from "@/components/services/IdentitySlipModal";
import { SlipActions, SlipTemplateSwitch } from "@/components/services/SlipActions";
import {
  SavedRetrievalsCard,
  type SavedRetrievalSummary,
} from "@/components/services/SavedRetrievalsCard";
import { Button } from "@/components/ui/Button";
import { Glyph } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { CheckoutSkeleton } from "@/components/services/CheckoutSkeleton";
import { cn } from "@/lib/cn";
import {
  downloadIdentitySlip,
  printIdentitySlip,
  shareIdentitySlip,
  type IdentitySlipData,
  type SlipTemplate,
} from "@/lib/identity-slip-export";
import { formatPrice } from "@/lib/money";
import { identityRefundError } from "@/lib/receipt-text";
import { usePurchase, type PaidOrder, type PurchaseReply } from "@/hooks/usePurchase";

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

type Catalog = {
  configured?: boolean;
  sandboxMode?: boolean;
  services: IdentityCatalogItem[];
};

type VerifyReply = PurchaseReply & {
  refunded?: boolean;
  transaction?: PaidOrder & { maskedIdentifier: string };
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

const CAC_TYPES = ["RC", "BN", "IT", "LP", "LLP"] as const;

export default function IdentityService({
  selfPhone,
  initialCode,
}: {
  selfPhone?: string;
  initialCode?: string;
}) {
  const prefersReduced = useReducedMotion();
  const inputId = useId();
  const hintId = useId();
  const fieldErrorId = useId();
  const formId = useId();
  const slipAnchorRef = useRef<HTMLDivElement | null>(null);
  const savedAnchorRef = useRef<HTMLDivElement | null>(null);

  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [seenCatalog, setSeenCatalog] = useState<Catalog | null>(null);
  const [selectedCode, setSelectedCode] = useState(initialCode?.toUpperCase() ?? "");
  const [identifier, setIdentifier] = useState("");
  const [touched, setTouched] = useState(false);
  const [companyType, setCompanyType] = useState<string>("RC");
  const [consent, setConsent] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  /** What the PIN sheet was opened for. It stays readable if the list changes under it. */
  const [asked, setAsked] = useState<{
    name: string;
    rows: { label: string; value: string; mono?: boolean }[];
  } | null>(null);

  // Verified result + slip export studio & native modal state
  const [slipResult, setSlipResult] = useState<IdentitySlipData | null>(null);
  const [slipTemplate, setSlipTemplate] = useState<SlipTemplate>("premium");
  const [slipModalOpen, setSlipModalOpen] = useState(false);
  const [modalFromVault, setModalFromVault] = useState(false);
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);

  // Persisted per-user Saved Retrievals history vault
  const [savedItems, setSavedItems] = useState<SavedRetrievalSummary[]>([]);
  const [savedLoaded, setSavedLoaded] = useState(false);
  const [openingSavedRef, setOpeningSavedRef] = useState<string | null>(null);
  const [savedError, setSavedError] = useState<string | null>(null);

  const loadCatalog = useCallback(
    () =>
      fetch("/api/identity/catalog")
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((next: Catalog) => {
          setCatalog(next);
          setCatalogFailed(false);
        })
        .catch(() => setCatalogFailed(true)),
    []
  );

  useEffect(() => {
    void loadCatalog();
    fetch("/api/identity/history")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((hist) => {
        if (Array.isArray(hist?.items)) setSavedItems(hist.items);
      })
      .catch(() => {})
      .finally(() => setSavedLoaded(true));
  }, [loadCatalog]);

  const purchase = usePurchase<VerifyReply>({
    endpoint: "/api/identity/verify",
    onPricesMoved: loadCatalog,
    failureText: (reply) => (reply.refunded ? identityRefundError(reply.error) : reply.error),
    onPaid: showResult,
  });

  const services = catalog?.services ?? [];
  // Decided once per list: typing must not move the selection afterwards.
  if (catalog && catalog !== seenCatalog) {
    setSeenCatalog(catalog);
    if (!services.some((s) => s.code === selectedCode) && !identifier.trim()) {
      setSelectedCode(services[0]?.code ?? "");
    }
  }
  const activeService = services.find((s) => s.code === selectedCode) ?? null;
  const activeMeta = activeService ? IDENTITY_META[activeService.code] : undefined;

  function selectService(code: string) {
    if (code === selectedCode) return;
    setSelectedCode(code);
    setIdentifier("");
    setTouched(false);
    purchase.setError(null);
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

  const identifierError = validateIdentifierOnly(identifier, activeService);
  const fieldError = touched ? identifierError : null;
  const inputValid = identifierError === null;

  const { balance } = purchase;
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
      purchase.setError(null);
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
    purchase.setError(null);
    if (!activeService || identifierError) {
      purchase.setError(identifierError);
      return;
    }
    if (!consent) {
      purchase.setError("Tick the consent box before verifying.");
      return;
    }
    setExportNote(null);
    setAsked({
      name: activeService.name,
      rows: [
        {
          label: activeService.inputLabel,
          value: activeService.requiresCompanyType
            ? `${companyType}-${identifier.trim()}`
            : formatGroupedDigits(identifier.trim(), activeService.code),
          mono: true,
        },
        { label: "Database", value: activeMeta?.registry || "Prembly" },
        { label: "You get", value: "PDF and image report" },
      ],
    });
    purchase.begin(activeService.price, {
      serviceCode: activeService.code,
      identifier: identifier.trim(),
      companyType: activeService.requiresCompanyType ? companyType : undefined,
      consent,
    });
  }

  function showResult({ transaction, verification }: VerifyReply) {
    if (!transaction || !verification) return;
    const issuedAt = transaction.deliveredAt || new Date().toISOString();
    setSlipResult({
      orderRef: transaction.orderRef,
      reference: verification.reference,
      serviceCode: verification.serviceCode,
      serviceName: verification.serviceName,
      sandboxMode: verification.sandboxMode,
      verified: verification.verified,
      issuedAt,
      subjectName: verification.subjectName,
      record: verification.record,
    });
    setSlipTemplate(verification.supportsPremiumSlip ? "premium" : "standard");
    setModalFromVault(false);

    if (verification.verified) {
      const summary: SavedRetrievalSummary = {
        id: transaction.orderRef,
        orderRef: transaction.orderRef,
        serviceCode: verification.serviceCode,
        serviceName: verification.serviceName,
        maskedIdentifier: transaction.maskedIdentifier,
        subjectName: verification.subjectName,
        reference: verification.reference,
        verified: true,
        sandboxMode: verification.sandboxMode,
        supportsPremium: verification.supportsPremiumSlip,
        amountPaid: transaction.amount,
        createdAt: issuedAt,
      };
      setSavedItems((prev) => [
        summary,
        ...prev.filter((item) => item.orderRef !== summary.orderRef),
      ]);
    }

    purchase.sheet.onClose();

    // Mobile (<lg): present freshly paid retrieval inside the native top-layer Slip Modal
    // right after the PIN sheet finishes closing. Desktop keeps the split-studio live view.
    if (window.innerWidth < 1024) {
      window.setTimeout(() => setSlipModalOpen(true), 120);
    } else {
      window.setTimeout(() => {
        slipAnchorRef.current?.scrollIntoView({
          behavior: prefersReduced ? "auto" : "smooth",
          block: "start",
        });
      }, 120);
    }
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

  // What is there on first load arrives with its section.
  const checkArrives = useEntrance(activeService?.code ?? "", { first: false });

  if (catalogFailed && !catalog) {
    return (
      <CheckoutUnavailable
        title="Prices could not load"
        text="Check your connection and try again."
        onRetry={loadCatalog}
      />
    );
  }
  if (!catalog || !savedLoaded || !purchase.ready) {
    return <CheckoutSkeleton />;
  }

  const paused = catalog.configured === false || services.length === 0;
  const sandboxMode = Boolean(catalog.sandboxMode);
  const savedCard = (
    <SavedRetrievalsCard
      items={savedItems}
      openingRef={openingSavedRef}
      onOpen={openSavedRetrieval}
      onDelete={deleteSavedRetrieval}
      error={savedError}
    />
  );
  const expectedLen = activeMeta?.expectedLen;
  const digitCount = identifier.replace(/\D/g, "").length;
  const slip = slipResult;
  const isVerified = Boolean(slip?.verified);
  const previewName = activeService?.name ?? slip?.serviceName;
  const previewCode = slip?.serviceCode || activeService?.code;
  const isNinPreview = previewCode === "NIN_VERIFY" || previewCode === "NIN_PHONE";
  const isNumeric =
    activeService?.code !== "VEHICLE_PLATE" && activeService?.code !== "CAC_CHECK";

  const activeIdentifierPreview = activeService && identifier.trim()
    ? activeService.requiresCompanyType
      ? `${companyType} ${identifier.trim()}`
      : formatGroupedDigits(identifier.trim(), activeService.code)
    : "—";

  const { pending } = purchase.sheet;
  const submitLabel = pending ? "Verifying…" : "Verify";

  return (
    <>
      {paused ? (
        <div className="space-y-gutter px-3 pb-3 lg:px-gutter lg:pb-gutter">
          <div className="surface max-w-xl p-5 lg:p-7">
            <Glyph name="identity" size={40} />
            <h2 className="display mt-4 text-2xl text-ink">
              Identity checks are paused
            </h2>
            <p className="mt-2 text-sm text-ink/72">
              NIN, BVN, TIN and CAC checks will appear here once they are switched on.
            </p>
          </div>
          {savedCard}
        </div>
      ) : (
        <div className="px-3 pb-8 lg:px-gutter lg:pb-gutter">
          <div className="bento grid-cols-1 lg:grid-cols-12">
            <form
              id={formId}
              noValidate
              className="min-w-0 space-y-gutter lg:col-span-7"
              onSubmit={(e) => {
                e.preventDefault();
                openConfirm();
              }}
            >
              {/* Tiles move, not the form: it holds the fixed bar. */}
              <section className="rise surface space-y-3 p-4 lg:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">
                    What do you want to check?
                  </h2>
                  <div className="flex items-center gap-2">
                    {sandboxMode && (
                      <span className="rounded-[8px] bg-warning-soft px-2.5 py-1 text-xs font-bold text-warning">
                        Test mode
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        savedAnchorRef.current?.scrollIntoView({
                          behavior: prefersReduced ? "auto" : "smooth",
                          block: "start",
                        })
                      }
                      className="pressable inline-flex h-11 items-center gap-1.5 rounded-control bg-well px-3 text-[13px] font-bold text-ink hover:bg-well-2"
                    >
                      Saved{savedItems.length > 0 ? ` (${savedItems.length})` : ""}
                    </button>
                  </div>
                </div>
                <div
                  role="tablist"
                  aria-label="Identity check type"
                  className="grid grid-cols-2 gap-1.5 sm:grid-cols-3"
                >
                  {services.map((svc) => {
                    const selected = svc.code === activeService?.code;
                    return (
                      <button
                        key={svc.code}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => selectService(svc.code)}
                        className="option-card pressable flex min-h-24 min-w-0 flex-col items-start justify-between gap-2 p-3.5 text-left"
                      >
                        <span className="max-w-full text-[15px] font-bold leading-5">
                          {svc.shortName}
                        </span>
                        <span className="num text-[13px] font-semibold text-ink/72">
                          {formatPrice(svc.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p
                  key={activeService?.code}
                  className={cn("text-xs leading-5 text-ink/65", checkArrives && "rise")}
                >
                  {activeService?.description ?? "Select a verification service"}
                </p>
              </section>

              {activeService && (
                <>
                  <section className="rise surface space-y-4 p-4 [--i:1] lg:p-6">
                    <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">
                      Details to check
                    </h2>

                    {activeService.requiresCompanyType && (
                      <fieldset className={cn(checkArrives && "rise")}>
                        <legend className="mb-2 text-[13px] font-semibold text-ink">
                          Registration prefix
                        </legend>
                        <div className="grid grid-cols-5 gap-1.5">
                          {CAC_TYPES.map((type) => (
                            <label
                              key={type}
                              data-selected={companyType === type}
                              className="chip num w-full cursor-pointer px-1 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-(--focus)"
                            >
                              <input
                                type="radio"
                                name={`${inputId}-prefix`}
                                value={type}
                                checked={companyType === type}
                                onChange={() => setCompanyType(type)}
                                className="sr-only"
                              />
                              {type}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    )}

                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label htmlFor={inputId} className="text-[13px] font-semibold text-ink">
                          {activeService.inputLabel}
                        </label>
                        {expectedLen ? (
                          <span
                            className={cn(
                              "num inline-flex items-center gap-1 text-xs font-bold",
                              inputValid ? "text-success" : "text-ink/65"
                            )}
                          >
                            {inputValid && <Icon name="check" size={13} />}
                            {digitCount}/{expectedLen}
                          </span>
                        ) : null}
                      </div>

                      <div
                        className={cn(
                          "flex items-center gap-1.5 rounded-control border bg-card pl-3.5 pr-1.5 transition-[border-color,box-shadow] focus-within:ring-1",
                          fieldError
                            ? "border-danger focus-within:ring-danger"
                            : "border-line-strong focus-within:border-forest focus-within:ring-forest-line"
                        )}
                      >
                        {activeService.requiresCompanyType && (
                          <span className="num shrink-0 rounded-[7px] bg-well px-2 py-0.5 text-xs font-bold text-ink">
                            {companyType}
                          </span>
                        )}
                        <input
                          id={inputId}
                          type="text"
                          value={identifier}
                          inputMode={isNumeric ? "numeric" : "text"}
                          autoComplete="off"
                          spellCheck={false}
                          maxLength={activeService.code === "CAC_CHECK" ? 16 : 12}
                          placeholder={activeService.inputPlaceholder}
                          aria-invalid={fieldError ? "true" : "false"}
                          aria-describedby={fieldError ? `${hintId} ${fieldErrorId}` : hintId}
                          onBlur={() => setTouched(true)}
                          onChange={(e) => {
                            const raw = e.target.value;
                            purchase.setError(null);
                            if (isNumeric) {
                              setIdentifier(raw.replace(/\D/g, "").slice(0, 11));
                            } else {
                              setIdentifier(raw.toUpperCase());
                            }
                          }}
                          className="num h-14 w-full min-w-0 bg-transparent text-xl font-bold text-ink outline-none placeholder:text-base placeholder:font-normal placeholder:text-ink/40"
                        />
                        {!expectedLen && identifier && (
                          <button
                            type="button"
                            onClick={() => {
                              setIdentifier("");
                              purchase.setError(null);
                            }}
                            aria-label="Clear input"
                            className="grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink/65 hover:text-ink"
                          >
                            <Icon name="x" size={16} />
                          </button>
                        )}
                        {activeService.code === "NIN_PHONE" && selfPhone && (
                          <button
                            type="button"
                            onClick={() => {
                              setIdentifier(selfPhone);
                              setTouched(true);
                              purchase.setError(null);
                            }}
                            className="pressable h-11 shrink-0 rounded-[11px] bg-well px-2.5 text-xs font-bold text-ink hover:bg-well-2"
                          >
                            My number
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={pasteClipboard}
                          className="pressable h-11 shrink-0 rounded-[11px] bg-well px-3 text-xs font-bold text-ink hover:bg-well-2"
                        >
                          Paste
                        </button>
                      </div>
                      <p id={hintId} className="mt-1.5 text-xs leading-5 text-ink/65">
                        {activeService.inputHint}
                      </p>
                      {fieldError && (
                        <p id={fieldErrorId} className="rise mt-1 flex items-start gap-1.5 text-[13px] text-danger">
                          <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
                          <span>{fieldError}</span>
                        </p>
                      )}
                    </div>

                    <label className="flex cursor-pointer items-start gap-3 rounded-[18px] bg-well p-3.5">
                      <input
                        type="checkbox"
                        checked={consent}
                        onChange={(e) => {
                          setConsent(e.target.checked);
                          purchase.setError(null);
                        }}
                        className="mt-0.5 h-5 w-5 shrink-0 accent-(--forest)"
                      />
                      <span className="text-[13px] leading-5 text-ink">
                        <span className="font-bold">I have this person&apos;s consent</span>{" "}
                        <span className="text-ink/72">
                          to check their details, as the Nigeria Data Protection Act requires.
                          If the check service is unavailable, you are refunded.
                        </span>
                      </span>
                    </label>

                    {purchase.error && (
                      <p role="alert" className="rise flex items-start gap-2 rounded-[18px] bg-danger-soft px-3.5 py-3 text-sm font-medium text-danger">
                        <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
                        <span className="min-w-0">{purchase.error}</span>
                      </p>
                    )}
                  </section>

                  <PayBar
                    total={activeService.price}
                    note={
                      insufficient
                        ? "Your wallet balance is too low"
                        : (purchase.error ??
                          (balance != null ? `Balance after ${formatPrice(balance - activeService.price)}` : undefined))
                    }
                    noteTone={insufficient || purchase.error ? "danger" : undefined}
                    addMoney={insufficient}
                  >
                    <Button type="submit" size="lg" fullWidth disabled={pending}>
                      {submitLabel}
                    </Button>
                  </PayBar>
                </>
              )}
            </form>

            <div
              ref={slipAnchorRef}
              className={cn(
                "rise hidden min-w-0 scroll-mt-20 space-y-gutter self-start [--i:2] lg:col-span-5 lg:block",
                !slip && "lg:sticky lg:top-20"
              )}
            >
              {slip && !slip.verified ? (
                <div role="status" className="rounded-card bg-danger-soft p-5 text-sm">
                  <p className="display text-2xl text-danger">
                    No matching record found
                  </p>
                  <p className="mt-2 text-ink">
                    Check the number you entered before running another lookup.
                  </p>
                  <p className="num mt-2 text-xs text-ink/72">{slip.orderRef}</p>
                </div>
              ) : slip && previewName && previewCode ? (
                <>
                  {isNinPreview && (
                    <div className="surface p-1.5">
                      <SlipTemplateSwitch template={slipTemplate} onChange={setSlipTemplate} />
                    </div>
                  )}
                  <IdentityPreview
                    slip={slip}
                    serviceName={previewName}
                    serviceCode={previewCode}
                    identifierPreview={activeIdentifierPreview}
                    template={slipTemplate}
                    copiedKey={copiedKey}
                    onCopy={copyValue}
                  />
                  {isVerified && (
                    <div className="surface space-y-2 p-3">
                      <SlipActions
                        busy={exportBusy}
                        onPrint={handlePrintDesktop}
                        onExport={handleExport}
                      />
                      <Button
                        variant="ghost"
                        fullWidth
                        onClick={() => {
                          setSlipResult(null);
                          setIdentifier("");
                          setTouched(false);
                          setConsent(false);
                        }}
                      >
                        Clear and start a new check
                      </Button>
                    </div>
                  )}
                  {exportNote && (
                    <p role="status" className="rounded-[18px] bg-info-soft px-3 py-2.5 text-center text-[13px] font-semibold text-info">
                      {exportNote}
                    </p>
                  )}
                </>
              ) : null}

              {activeService && (
                <aside aria-label="Order summary">
                  <SummaryTile
                    title={activeService.name}
                    rows={[
                      {
                        label: activeService.inputLabel,
                        value: activeIdentifierPreview === "—" ? "" : activeIdentifierPreview,
                      },
                      { label: "Database", value: activeMeta?.registry || "Prembly" },
                      { label: "You get", value: "PDF and image report" },
                    ]}
                    total={activeService.price}
                    balance={balance}
                    note="You confirm with your PIN."
                  >
                    <Button type="submit" form={formId} size="lg" fullWidth disabled={pending}>
                      {submitLabel} · <span className="num">{formatPrice(activeService.price)}</span>
                    </Button>
                  </SummaryTile>
                </aside>
              )}
            </div>

            <div ref={savedAnchorRef} className="rise min-w-0 scroll-mt-20 [--i:3] lg:col-span-12">
              {savedCard}
            </div>
          </div>
        </div>
      )}

      <ConfirmPurchaseSheet {...purchase.sheet} what={asked?.name ?? ""} rows={asked?.rows ?? []} />

      {/* Native top-layer modal for freshly paid slips (mobile) and saved reprints */}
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
