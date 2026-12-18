"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { cn } from "@/lib/cn";
import { triggerHaptic } from "@/lib/haptics";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import {
  buildBarcodeWeights,
  buildReceiptSummaryText,
  buildSocialShareUrls,
  downloadReceiptFile,
  formatReceiptIssuedAt,
  humanizeReceiptService,
  resolveReceiptChannel,
  resolveReceiptStatus,
  shareReceiptFile,
  type ReceiptExportInput,
} from "@/lib/receipt-export";

type Props = {
  orderRef: string;
  service: string;
  amount: number;
  phone?: string | null;
  networkCode?: string | null;
  meterNumber?: string | null;
  smartCardNumber?: string | null;
  planName?: string;
  ussdHint?: string | null;
  status?: string;
  token?: string | null;
  tokenLabel?: string;
  customerName?: string | null;
  payerName?: string | null;
  channel?: string | null;
  issuedAt?: string | Date | null;
  onClose?: () => void;
  celebrate?: boolean;
};

type BusyAction =
  | null
  | "download-image"
  | "download-pdf"
  | "share-image"
  | "share-pdf";

export function ReceiptCard({
  orderRef,
  service,
  amount,
  phone,
  networkCode,
  meterNumber,
  smartCardNumber,
  planName,
  ussdHint,
  status = "DELIVERED",
  token,
  tokenLabel = "Token / PIN",
  customerName,
  payerName,
  channel,
  issuedAt,
  onClose,
  celebrate = false,
}: Props) {
  const reduced = useReducedMotion();
  const { active: transactionBlocking } = useBlockingLoader();
  const [copiedRef, setCopiedRef] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [busy, setBusy] = useState<BusyAction>(null);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const celebrated = useRef(false);

  const exportInput = useMemo<ReceiptExportInput>(
    () => ({
      orderRef,
      service,
      status,
      amount,
      phone,
      networkCode,
      meterNumber,
      smartCardNumber,
      customerName,
      payerName,
      channel,
      token,
      tokenLabel,
      planName,
      issuedAt,
    }),
    [
      orderRef,
      service,
      status,
      amount,
      phone,
      networkCode,
      meterNumber,
      smartCardNumber,
      customerName,
      payerName,
      channel,
      token,
      tokenLabel,
      planName,
      issuedAt,
    ]
  );

  const st = resolveReceiptStatus(status);
  const delivered = st.tone === "success";
  const playCelebration = celebrate && delivered && !reduced;
  const serviceName = humanizeReceiptService(service);
  const issuedLabel = formatReceiptIssuedAt(issuedAt);
  const channelName = resolveReceiptChannel(exportInput);
  const amountLabel =
    service.toUpperCase() === "WALLET_FUND" ? "Amount Credited" : "Amount Paid";

  const formattedAmount = formatNaira(amount);
  const dotIdx = formattedAmount.lastIndexOf(".");
  const wholeAmount = dotIdx > 0 ? formattedAmount.slice(0, dotIdx) : formattedAmount;
  const fracAmount = dotIdx > 0 ? formattedAmount.slice(dotIdx) : "";

  const summaryLine = [
    planName || serviceName,
    phone ? formatPhoneDisplay(phone) : meterNumber || smartCardNumber || "",
  ]
    .filter(Boolean)
    .join(" · ");

  const barcodeWeights = useMemo(
    () => buildBarcodeWeights(orderRef, 26),
    [orderRef]
  );

  useEffect(() => {
    if (
      !celebrate ||
      !delivered ||
      transactionBlocking ||
      celebrated.current
    ) {
      return;
    }
    celebrated.current = true;
    triggerHaptic("success");
  }, [celebrate, delivered, transactionBlocking]);

  function flash(tone: "ok" | "error", text: string) {
    setFeedback({ tone, text });
    window.setTimeout(() => {
      setFeedback((cur) => (cur?.text === text ? null : cur));
    }, 4200);
  }

  async function copyRef() {
    try {
      await navigator.clipboard.writeText(orderRef);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 1600);
    } catch {
      /* ignore */
    }
  }

  async function copyToken() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token.replace(/\s/g, ""));
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 1600);
    } catch {
      /* ignore */
    }
  }

  async function handleDownload(format: "image" | "pdf") {
    if (busy) return;
    setBusy(format === "image" ? "download-image" : "download-pdf");
    try {
      const filename = await downloadReceiptFile(exportInput, format);
      flash("ok", `Saved ${filename}`);
    } catch {
      if (format === "pdf") {
        window.open(
          `/api/receipts/${encodeURIComponent(orderRef)}?format=pdf`,
          "_blank",
          "noopener,noreferrer"
        );
      } else {
        flash("error", "Could not generate image on this browser.");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleShare(format: "image" | "pdf") {
    if (busy) return;
    setBusy(format === "image" ? "share-image" : "share-pdf");
    try {
      const res = await shareReceiptFile(exportInput, format);
      if (res.outcome === "shared") {
        flash(
          "ok",
          format === "image" ? "Receipt image shared" : "Receipt PDF shared"
        );
      } else if (res.outcome === "downloaded") {
        flash(
          "ok",
          `${format === "image" ? "PNG image" : "PDF"} downloaded (${res.filename}) — attach it to email, WhatsApp, or social media.`
        );
      }
    } catch {
      flash("error", "Could not prepare receipt file for sharing.");
    } finally {
      setBusy(null);
    }
  }

  if (celebrate && delivered && transactionBlocking) {
    return <div className="min-h-[480px]" aria-hidden />;
  }

  return (
    <motion.section
      className="space-y-3"
      initial={
        playCelebration
          ? { opacity: 0, y: 24, scale: 0.98, filter: "blur(8px)" }
          : false
      }
      animate={
        playCelebration
          ? { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }
          : undefined
      }
      transition={{
        delay: playCelebration ? 0.08 : 0,
        duration: playCelebration ? 0.62 : 0,
        ease: [0.16, 1, 0.3, 1],
      }}
      aria-label={`DataGrid receipt for ${orderRef}`}
    >
      {/* ── Matured Executive Transaction Receipt Sheet ── */}
      <article className="relative overflow-hidden rounded-[20px] border border-ink/[0.11] bg-white shadow-[0_20px_54px_-30px_rgba(7,36,25,0.3)]">
        {/* Top forest-green to warm-gold hairline accent */}
        <div
          className="h-[4px] w-full bg-gradient-to-r from-[#072d20] via-[#168653] to-[#d49430]"
          aria-hidden
        />

        {/* Subtle security watermark */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-center gap-20 -rotate-[22deg] opacity-[0.026]"
        >
          <span className="font-mono-num whitespace-nowrap text-xl font-extrabold tracking-[0.26em] text-[#072d20]">
            DATAGRID · VERIFIED
          </span>
          <span className="font-mono-num whitespace-nowrap text-xl font-extrabold tracking-[0.26em] text-[#072d20]">
            DATAGRID · VERIFIED
          </span>
        </div>

        <div className="relative z-10 p-4 sm:p-6">
          {/* Masthead */}
          <header className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div className="rounded-[10px] border border-ink/[0.08] bg-white p-0.5 shadow-2xs">
                <BrandLogo variant="mark" className="w-8 sm:w-9" alt="" />
              </div>
              <div className="min-w-0">
                <p className="text-[17px] font-bold leading-tight tracking-[-0.025em] text-[#072419] sm:text-[18px]">
                  DataGrid
                </p>
                <p className="font-mono-num mt-0.5 truncate text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink/50 sm:text-[10px]">
                  Official Transaction Receipt
                </p>
              </div>
            </div>

            <div className="shrink-0 text-right">
              <span
                className="font-mono-num inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em]"
                style={{
                  backgroundColor: st.pillBg,
                  borderColor: st.pillBorder,
                  color: st.pillText,
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: st.dot }}
                  aria-hidden
                />
                {st.label}
              </span>
              <p className="font-mono-num mt-1.5 text-[10px] text-ink/48">
                {issuedLabel}
              </p>
            </div>
          </header>

          {/* Amount Summary Band (private-banking alabaster card) */}
          <section className="mt-4 rounded-[15px] border border-ink/[0.08] bg-[#f7f8f5] px-4 py-4 sm:mt-5 sm:px-5 sm:py-4.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-ink/52">
                {amountLabel}
              </p>
              <p
                className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.11em]"
                style={{ color: st.pillText }}
              >
                {st.headline}
              </p>
            </div>

            <p
              className={cn(
                "font-num mt-2 whitespace-nowrap font-bold leading-none tracking-[-0.04em] text-[#072419]",
                formattedAmount.length > 22
                  ? "text-[22px] sm:text-[26px]"
                  : formattedAmount.length > 16
                    ? "text-[26px] sm:text-[32px]"
                    : "text-[31px] sm:text-[38px]"
              )}
            >
              {wholeAmount}
              {fracAmount ? (
                <span className="text-[0.6em] font-semibold text-[#072419]/45">
                  {fracAmount}
                </span>
              ) : null}
            </p>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink/60">
              <span className="min-w-0 truncate font-medium text-ink/75">
                {summaryLine}
              </span>
              <span className="font-mono-num shrink-0 text-[11px] text-ink/50">
                {channelName}
              </span>
            </div>
          </section>

          {/* Structured Statement Details Ledger */}
          <div className="mt-5">
            <p className="font-mono-num text-[10px] font-bold uppercase tracking-[0.15em] text-green">
              Transaction Details
            </p>

            <dl className="mt-2 divide-y divide-ink/[0.07] border-t border-ink/[0.11]">
              {/* Reference Row with inline Copy */}
              <div className="flex items-center justify-between gap-3 py-2.5 sm:py-3">
                <dt className="shrink-0 text-xs text-ink/55">Reference</dt>
                <dd className="flex min-w-0 items-center justify-end gap-2">
                  <span className="font-mono-num truncate text-xs font-semibold text-ink sm:text-[13px]">
                    {orderRef}
                  </span>
                  <button
                    type="button"
                    onClick={copyRef}
                    data-haptic="selection"
                    aria-label="Copy transaction reference"
                    className="pressable font-mono-num shrink-0 rounded-md border border-ink/12 bg-[#f5f4ef] px-2 py-0.5 text-[10px] font-semibold text-green transition hover:border-green/35 hover:bg-white"
                  >
                    {copiedRef ? "Copied ✓" : "Copy"}
                  </button>
                </dd>
              </div>

              <StatementRow label="Service" value={serviceName} />
              {planName ? <StatementRow label="Product / Plan" value={planName} /> : null}
              {phone ? (
                <StatementRow
                  label="Recipient"
                  value={formatPhoneDisplay(phone)}
                  mono
                />
              ) : null}
              {networkCode ? (
                <StatementRow label="Network / Provider" value={networkCode} mono />
              ) : null}
              {meterNumber ? (
                <StatementRow label="Meter Number" value={meterNumber} mono />
              ) : null}
              {smartCardNumber ? (
                <StatementRow label="Smart Card / IUC" value={smartCardNumber} mono />
              ) : null}
              {customerName ? (
                <StatementRow label="Beneficiary" value={customerName} />
              ) : null}
              {payerName ? (
                <StatementRow label="Account Holder" value={payerName} />
              ) : null}
              <StatementRow label="Payment Channel" value={channelName} />
              <StatementRow label="Date & Time" value={issuedLabel} mono />
              <StatementRow
                label="Status"
                value={st.label}
                valueStyle={{ color: st.pillText }}
              />
            </dl>
          </div>

          {/* Token / PIN Vault (Electricity & Education PINs) */}
          {token ? (
            <section className="mt-4 overflow-hidden rounded-[14px] border border-[#072d20] bg-[#072419] p-4 text-white">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono-num text-[10px] font-bold uppercase tracking-[0.15em] text-[#f2a63d]">
                    {tokenLabel}
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/60">
                    Keep this code private
                  </p>
                </div>
                <button
                  type="button"
                  onClick={copyToken}
                  data-haptic="selection"
                  aria-label={`Copy ${tokenLabel}`}
                  className="pressable font-mono-num min-h-8 shrink-0 rounded-lg border border-white/15 bg-white/10 px-3 text-[10.5px] font-semibold text-white transition hover:bg-white/16"
                >
                  {copiedToken ? "Copied ✓" : "Copy code"}
                </button>
              </div>
              <p className="font-mono-num mt-3.5 break-all text-[19px] font-bold leading-snug tracking-[0.12em] text-white sm:text-[22px]">
                {token}
              </p>
            </section>
          ) : null}

          {ussdHint ? (
            <p className="font-mono-num mt-3.5 rounded-xl border border-amber/25 bg-amber/[0.08] px-3 py-2.5 text-[11px] leading-relaxed text-ink/70">
              Balance check · {ussdHint}
            </p>
          ) : null}

          {/* Official Authenticity Footer + Micro-Barcode */}
          <footer className="mt-5 flex flex-col items-start justify-between gap-3 border-t border-ink/[0.1] pt-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-green/[0.1] text-green"
                aria-hidden
              >
                <ShieldCheckIcon />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">
                  Verified by DataGrid
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-ink/50">
                  Electronically generated · datagrid-ng.com
                </p>
              </div>
            </div>

            <div className="shrink-0 sm:text-right">
              <MicroBarcode weights={barcodeWeights} />
              <p className="font-mono-num mt-1 text-[9.5px] tracking-[0.06em] text-ink/45">
                {orderRef.slice(-12)}
              </p>
            </div>
          </footer>
        </div>
      </article>

      {/* Inline status feedback */}
      {feedback ? (
        <p
          role={feedback.tone === "error" ? "alert" : "status"}
          className={cn(
            "rounded-xl border px-3.5 py-2 text-xs font-medium",
            feedback.tone === "ok"
              ? "border-green/25 bg-green/[0.08] text-[#0a3c29]"
              : "border-danger/25 bg-danger/[0.07] text-danger"
          )}
        >
          {feedback.text}
        </p>
      ) : null}

      {/* Primary Export & Share Action Bar */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => void handleDownload("image")}
          disabled={busy !== null}
          className="pressable flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border border-ink/10 bg-white px-2 py-2 text-[11px] font-semibold text-ink/78 shadow-2xs transition hover:border-green/35 hover:text-green disabled:opacity-55"
        >
          {busy === "download-image" ? <Spinner className="h-4 w-4" /> : <ImageIcon />}
          <span>Save Image</span>
        </button>

        <button
          type="button"
          onClick={() => void handleDownload("pdf")}
          disabled={busy !== null}
          className="pressable flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border border-ink/10 bg-white px-2 py-2 text-[11px] font-semibold text-ink/78 shadow-2xs transition hover:border-green/35 hover:text-green disabled:opacity-55"
        >
          {busy === "download-pdf" ? <Spinner className="h-4 w-4" /> : <PdfIcon />}
          <span>Save PDF</span>
        </button>

        <button
          type="button"
          onClick={() => setShareOpen(true)}
          disabled={busy !== null}
          className="pressable flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl bg-[#072d20] px-2 py-2 text-[11px] font-semibold text-white shadow-[0_12px_24px_-14px_rgba(7,45,32,0.8)] transition hover:bg-[#0e4230] disabled:opacity-55"
          aria-label="Share receipt as image, PDF, email, or social media"
        >
          <ShareIcon />
          <span>Share</span>
        </button>
      </div>

      {onClose ? (
        <Button fullWidth size="lg" onClick={onClose}>
          Done
        </Button>
      ) : null}

      {shareOpen ? (
        <ReceiptShareDialog
          receipt={exportInput}
          busy={busy}
          onShareFile={handleShare}
          onDownloadFile={handleDownload}
          onCopiedSummary={() => flash("ok", "Receipt summary copied to clipboard")}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
    </motion.section>
  );
}

function ReceiptShareDialog({
  receipt,
  busy,
  onShareFile,
  onDownloadFile,
  onCopiedSummary,
  onClose,
}: {
  receipt: ReceiptExportInput;
  busy: BusyAction;
  onShareFile: (format: "image" | "pdf") => Promise<void>;
  onDownloadFile: (format: "image" | "pdf") => Promise<void>;
  onCopiedSummary: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onCloseRef.current();
    };
    dialog.addEventListener("close", handleClose);

    const supportsClosedBy =
      typeof HTMLDialogElement !== "undefined" &&
      "closedBy" in HTMLDialogElement.prototype;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    if (!supportsClosedBy) {
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
    }

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      if (!supportsClosedBy) {
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      }
      if (dialog.open) {
        dialog.close();
      }
    };
  }, []);

  const urls = useMemo(() => buildSocialShareUrls(receipt), [receipt]);
  const encodedRef = encodeURIComponent(receipt.orderRef);

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(buildReceiptSummaryText(receipt));
      setCopiedSummary(true);
      onCopiedSummary();
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      /* ignore */
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-auto max-h-[90dvh] w-[min(94vw,27rem)] flex-col overflow-hidden rounded-[22px] border border-ink/12 bg-white p-0 text-ink shadow-[0_32px_90px_-24px_rgba(4,24,16,0.45)] open:flex"
    >
      <header className="flex items-start justify-between gap-3 border-b border-ink/[0.08] px-5 py-4">
        <div className="min-w-0">
          <h1
            id={titleId}
            className="text-base font-bold tracking-[-0.02em] text-ink"
          >
            Share or Export Receipt
          </h1>
          <p className="font-mono-num mt-0.5 truncate text-[11px] text-ink/52">
            {receipt.orderRef} · {formatNaira(receipt.amount)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close share options"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-ink/10 bg-[#f5f4ef] text-lg leading-none text-ink/65 transition hover:text-ink"
        >
          ×
        </button>
      </header>

      <div className="space-y-4 overflow-y-auto p-5">
        {/* Primary File Share Options (Native OS Share Sheet on mobile / direct file export on desktop) */}
        <div className="space-y-2.5">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
            Share Receipt File
          </p>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void onShareFile("image")}
            className="pressable flex w-full items-center justify-between gap-3 rounded-2xl border border-green/20 bg-[#f5faf7] px-4 py-3.5 text-left transition hover:border-green/40 disabled:opacity-55"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#072d20] text-[#86efac]">
                {busy === "share-image" ? <Spinner className="h-4 w-4" /> : <ImageIcon />}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  Share as Image (PNG)
                </p>
                <p className="mt-0.5 text-xs text-ink/55">
                  High-resolution card · WhatsApp, Instagram, X, Telegram
                </p>
              </div>
            </div>
            <span className="font-mono-num shrink-0 text-xs font-semibold text-green">
              PNG →
            </span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void onShareFile("pdf")}
            className="pressable flex w-full items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-[#f8f7f3] px-4 py-3.5 text-left transition hover:border-green/35 disabled:opacity-55"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-[#072d20] ring-1 ring-ink/10">
                {busy === "share-pdf" ? <Spinner className="h-4 w-4" /> : <PdfIcon />}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  Share as PDF Document
                </p>
                <p className="mt-0.5 text-xs text-ink/55">
                  Official A4 receipt · Email, accounting &amp; archiving
                </p>
              </div>
            </div>
            <span className="font-mono-num shrink-0 text-xs font-semibold text-ink/70">
              PDF →
            </span>
          </button>
        </div>

        {/* Direct Social & Email Shortcuts */}
        <div className="space-y-2.5">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">
            Send via Apps &amp; Email
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <a
              href={urls.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="pressable flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-ink/10 bg-white px-2 py-2 text-[11px] font-semibold text-ink/80 transition hover:border-green/40 hover:text-green"
            >
              <span className="text-xs font-bold text-[#16a34a]">WA</span>
              <span>WhatsApp</span>
            </a>
            <a
              href={urls.email}
              className="pressable flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-ink/10 bg-white px-2 py-2 text-[11px] font-semibold text-ink/80 transition hover:border-green/40 hover:text-green"
            >
              <MailIcon />
              <span>Email</span>
            </a>
            <a
              href={urls.twitter}
              target="_blank"
              rel="noopener noreferrer"
              className="pressable flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-ink/10 bg-white px-2 py-2 text-[11px] font-semibold text-ink/80 transition hover:border-green/40 hover:text-green"
            >
              <span className="font-mono-num text-xs font-bold text-ink">𝕏</span>
              <span>X / Post</span>
            </a>
            <a
              href={urls.telegram}
              target="_blank"
              rel="noopener noreferrer"
              className="pressable flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-ink/10 bg-white px-2 py-2 text-[11px] font-semibold text-ink/80 transition hover:border-green/40 hover:text-green"
            >
              <span className="font-mono-num text-xs font-bold text-[#0284c7]">TG</span>
              <span>Telegram</span>
            </a>
          </div>
        </div>

        {/* Utility Row: Direct Save, Print, Copy */}
        <div className="grid grid-cols-3 gap-2 border-t border-ink/[0.08] pt-3.5">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void onDownloadFile("image")}
            className="pressable min-h-9 rounded-xl border border-ink/10 bg-[#f8f7f3] px-2 text-xs font-semibold text-ink/75 transition hover:bg-white hover:text-ink disabled:opacity-50"
          >
            Save PNG
          </button>
          <a
            href={`/api/receipts/${encodedRef}?format=html&print=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="pressable flex min-h-9 items-center justify-center rounded-xl border border-ink/10 bg-[#f8f7f3] px-2 text-xs font-semibold text-ink/75 transition hover:bg-white hover:text-ink"
          >
            Print
          </a>
          <button
            type="button"
            onClick={() => void copySummary()}
            className="pressable min-h-9 rounded-xl border border-ink/10 bg-[#f8f7f3] px-2 text-xs font-semibold text-ink/75 transition hover:bg-white hover:text-ink"
          >
            {copiedSummary ? "Copied ✓" : "Copy text"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function StatementRow({
  label,
  value,
  mono = false,
  valueStyle,
}: {
  label: string;
  value: string;
  mono?: boolean;
  valueStyle?: React.CSSProperties;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 sm:py-3">
      <dt className="shrink-0 text-xs text-ink/55">{label}</dt>
      <dd
        style={valueStyle}
        className={cn(
          "max-w-[66%] break-words text-right text-xs font-semibold leading-snug text-ink sm:text-[13px]",
          mono && "font-mono-num"
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function MicroBarcode({ weights }: { weights: number[] }) {
  const rects = useMemo(() => {
    const total = weights.reduce((a, b) => a + b + 1.2, 0);
    const unit = 96 / total;
    return weights.reduce<{ x: number; items: { x: number; w: number }[] }>(
      (acc, w) => {
        acc.items.push({ x: acc.x, w: w * unit });
        acc.x += (w + 1.2) * unit;
        return acc;
      },
      { x: 0, items: [] }
    ).items;
  }, [weights]);

  return (
    <svg
      width="96"
      height="24"
      viewBox="0 0 96 24"
      className="inline-block fill-[#072419]/75"
      aria-hidden
    >
      {rects.map((bar, idx) => (
        <rect
          key={idx}
          x={bar.x.toFixed(2)}
          y="0"
          width={bar.w.toFixed(2)}
          height="24"
          rx="0.5"
        />
      ))}
    </svg>
  );
}

function ShieldCheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
      <path
        d="M12 3.5 19 6v5.2c0 4.2-2.8 7.8-7 9.3-4.2-1.5-7-5.1-7-9.3V6l7-2.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="m9 12 2 2 4-4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ImageIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
      <rect
        x="3.5"
        y="4.5"
        width="17"
        height="15"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <circle cx="9" cy="9.5" r="1.4" fill="currentColor" />
      <path
        d="m4.5 17 4.8-4.5 3.2 3 3-2.6 4 4.1"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PdfIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
      <path
        d="M7 3.5h6.5L18.5 8.5V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 3.5v5h5M8.5 13.5h7M8.5 16.5h4.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
      <circle cx="18" cy="5" r="2.5" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="6" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="18" cy="19" r="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="m8.3 10.9 7.4-4.6M8.3 13.1l7.4 4.6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
      <rect
        x="3.5"
        y="5.5"
        width="17"
        height="13"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="m4.5 7 7.5 5.5L19.5 7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
