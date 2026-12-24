"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { cn } from "@/lib/cn";
import { triggerHaptic } from "@/lib/haptics";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import { ROOT_DOMAIN } from "@/lib/domains";
import {
  buildBarcodeWeights,
  downloadReceiptFile,
  formatReceiptIssuedAt,
  humanizeReceiptService,
  preloadReceiptAssets,
  resolveReceiptChannel,
  resolveReceiptStatus,
  shareReceiptFile,
  type ReceiptExportInput,
} from "@/lib/receipt-export";
import { receiptAmountLabel, tokenChunks, valueRows, waitingNote, type TransferIn } from "@/lib/receipt-text";

type Props = {
  orderRef: string;
  service: string;
  amount: number;
  phone?: string | null;
  networkCode?: string | null;
  meterNumber?: string | null;
  smartCardNumber?: string | null;
  planName?: string;
  /** Airtime or electricity delivered, when that is not what was paid. */
  faceValue?: number | null;
  ussdHint?: string | null;
  status?: string;
  token?: string | null;
  tokenLabel?: string;
  customerName?: string | null;
  payerName?: string | null;
  transferIn?: TransferIn | null;
  channel?: string | null;
  issuedAt?: string | Date | null;
  onClose?: () => void;
  celebrate?: boolean;
  /** Shown between the ticket and the actions (the status timeline). */
  timeline?: ReactNode;
  /** Extra actions under share and download (repeat, report a problem). */
  extraActions?: ReactNode;
  /** Ticket beside its actions on wide screens. For full pages, not sheets. */
  split?: boolean;
};

const TONES: Record<string, { icon: IconName | "undo"; circle: string; text: string }> = {
  success: { icon: "check", circle: "bg-success-soft text-success", text: "text-success" },
  warning: { icon: "clock", circle: "bg-warning-soft text-warning", text: "text-warning" },
  neutral: { icon: "undo", circle: "bg-info-soft text-info", text: "text-info" },
  danger: { icon: "x", circle: "bg-danger-soft text-danger", text: "text-danger" },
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
  faceValue,
  ussdHint,
  status = "DELIVERED",
  token,
  tokenLabel = "Token / PIN",
  customerName,
  payerName,
  transferIn,
  channel,
  issuedAt: issuedAtProp,
  onClose,
  celebrate = false,
  timeline,
  extraActions,
  split = false,
}: Props) {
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
  // A sheet opened straight after payment has no server time: keep the moment it was first shown.
  const [firstShownAt] = useState(() => new Date());
  const issuedAt = issuedAtProp || firstShownAt;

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
      transferIn,
      channel,
      token,
      tokenLabel,
      planName,
      faceValue,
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
      transferIn,
      channel,
      token,
      tokenLabel,
      planName,
      faceValue,
      issuedAt,
    ]
  );

  const st = resolveReceiptStatus(status);
  const delivered = st.tone === "success";
  const serviceName = humanizeReceiptService(service);
  const issuedLabel = formatReceiptIssuedAt(issuedAt);
  const channelName = resolveReceiptChannel(exportInput);
  const amountLabel = receiptAmountLabel(service, status, Boolean(transferIn));
  const tone = TONES[st.tone] ?? TONES.danger!;
  const note = waitingNote(service, status);
  const tokens = token ? tokenChunks(token) : [];

  const formattedAmount = formatNaira(amount);
  const dotIdx = formattedAmount.lastIndexOf(".");
  const wholeAmount = dotIdx > 0 ? formattedAmount.slice(0, dotIdx) : formattedAmount;
  const fracAmount = dotIdx > 0 ? formattedAmount.slice(dotIdx) : "";

  const summaryLine = transferIn
    ? `From ${transferIn.sender}`
    : [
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
    preloadReceiptAssets();
  }, []);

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
    <section
      className={cn(
        "space-y-4",
        split && "lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,1fr)] lg:items-start lg:gap-6 lg:space-y-0"
      )}
      aria-label={`DataGrid receipt for ${orderRef}`}
    >
      {/* Ticket: mirrors the exported image and PDF receipts. */}
      <article className="overflow-hidden rounded-card border border-line bg-card shadow-card">
        <header className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-7 sm:pt-6">
          <BrandLogo variant="lockup" />
          <p className="text-xs text-ink/65">Transaction receipt</p>
        </header>

        <div className="flex flex-col items-center px-5 pt-6 text-center sm:px-7">
          {/* Keyed so only a real status change pops it again. */}
          <span
            key={st.label}
            className={cn(
              "pop grid h-16 w-16 place-items-center rounded-full",
              // Straight after paying, wait for the "Processing" overlay to fade off.
              celebrate && "[--i:5]",
              tone.circle
            )}
          >
            {tone.icon === "undo" ? <UndoIcon /> : <Icon name={tone.icon} size={30} />}
          </span>
          <p role="status" className={cn("mt-3 text-[15px] font-semibold", tone.text)}>
            {st.headline}
          </p>
          <p
            className={cn(
              "num mt-1 max-w-full whitespace-nowrap font-bold leading-tight tracking-[-0.03em] text-ink",
              formattedAmount.length > 16
                ? "text-[26px] sm:text-[32px]"
                : "text-[36px] sm:text-[42px]"
            )}
          >
            {wholeAmount}
            {fracAmount ? (
              <span className="text-[0.6em] font-semibold text-ink/60">{fracAmount}</span>
            ) : null}
          </p>
          <p className="text-[13px] text-ink/65">{amountLabel}</p>
          {summaryLine ? (
            <p className="mt-1 break-words text-sm font-medium text-ink">{summaryLine}</p>
          ) : null}
          {note ? (
            <p className="mt-4 flex items-start gap-2.5 rounded-control bg-warning-soft px-4 py-3 text-left text-[13px] leading-relaxed text-ink">
              <span aria-hidden className="pulse-dot mt-1.5 h-2 w-2 shrink-0 rounded-full bg-warning" />
              <span>{note}</span>
            </p>
          ) : null}
        </div>

        {/* Perforation */}
        <div aria-hidden className="relative my-5 flex h-6 items-center px-6">
          <span className="absolute -left-3 h-6 w-6 rounded-full border border-line bg-canvas" />
          <span className="w-full border-t-2 border-dashed border-line" />
          <span className="absolute -right-3 h-6 w-6 rounded-full border border-line bg-canvas" />
        </div>

        {/* The full page (split) already rises as a whole. */}
        <dl className={cn("divide-y divide-line px-5 sm:px-7", !split && "rise [--i:2]")}>
          <div className="flex items-center justify-between gap-3 pb-1.5">
            <dt className="shrink-0 text-[13px] text-ink/65">Reference</dt>
            <dd className="flex min-w-0 items-center justify-end gap-1">
              <span className="num whitespace-nowrap text-right text-xs font-semibold tracking-tight text-ink min-[400px]:text-[13px] min-[400px]:tracking-normal">
                {orderRef}
              </span>
              <button
                type="button"
                onClick={copyRef}
                data-haptic="selection"
                aria-label="Copy transaction reference"
                className="pressable -mr-2.5 grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink/65 hover:bg-well hover:text-ink"
              >
                <Icon
                  name={copiedRef ? "check" : "copy"}
                  size={16}
                  className={copiedRef ? "text-success" : undefined}
                />
              </button>
              <span className="sr-only" role="status">
                {copiedRef ? "Reference copied" : ""}
              </span>
            </dd>
          </div>
          <StatementRow label="Date & time" value={issuedLabel} mono />
          <StatementRow label="Service category" value={serviceName} />
          {planName ? <StatementRow label="Product / package" value={planName} /> : null}
          {valueRows(service, amount, faceValue).map((row) => (
            <StatementRow key={row.label} label={row.label} value={formatNaira(row.naira)} mono />
          ))}
          {transferIn ? (
            <>
              <StatementRow label="Sender" value={transferIn.sender} />
              <StatementRow label="Recipient" value={transferIn.recipient} />
            </>
          ) : phone ? (
            <StatementRow label="Recipient" value={formatPhoneDisplay(phone)} mono />
          ) : null}
          {networkCode ? <StatementRow label="Network / provider" value={networkCode} /> : null}
          {meterNumber ? <StatementRow label="Meter number" value={meterNumber} mono /> : null}
          {smartCardNumber ? (
            <StatementRow label="Smart card / IUC" value={smartCardNumber} mono />
          ) : null}
          {customerName ? (
            <StatementRow label="Beneficiary / customer" value={customerName} />
          ) : null}
          {payerName && !transferIn ? <StatementRow label="Account holder" value={payerName} /> : null}
          <StatementRow label="Payment channel" value={channelName} />
          <StatementRow label="Status" value={st.label} className={tone.text} />
        </dl>

        {token ? (
          <section className="forest-card mx-5 mt-4 p-4 sm:mx-7">
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-xs text-moss-light">{tokenLabel} · keep private</p>
              <Button
                variant="inverse"
                size="sm"
                className="shrink-0 max-lg:h-11"
                onClick={copyToken}
                data-haptic="selection"
                aria-label={`Copy ${tokenLabel}`}
              >
                <Icon name={copiedToken ? "check" : "copy"} size={16} />
                {copiedToken ? "Copied" : "Copy"}
              </Button>
            </div>
            <div className="font-code mt-3 space-y-1 text-[17px] font-semibold leading-snug tracking-[0.04em] text-white sm:text-xl">
              {tokens.map((chunks, row) => (
                <p key={row}>
                  {chunks.map((chunk, i) => (
                    <span key={i} className="inline-block whitespace-pre">
                      {chunk}
                    </span>
                  ))}
                </p>
              ))}
            </div>
          </section>
        ) : null}

        {ussdHint ? (
          <p className="mx-5 mt-4 rounded-control bg-info-soft px-4 py-3 text-xs leading-relaxed text-ink sm:mx-7">
            Check your balance: <span className="num font-semibold">{ussdHint}</span>
          </p>
        ) : null}

        <footer className="mx-5 mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-line pb-5 pt-4 sm:mx-7 sm:pb-6">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-ink">Verified by DataGrid</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink/60">
              Electronically generated record · {ROOT_DOMAIN}
              <br />
              Quote the reference for support
            </p>
          </div>
          <div className="w-fit min-w-24 shrink-0">
            <MicroBarcode weights={barcodeWeights} />
            <p className="num mt-1 whitespace-nowrap text-right text-[11px] text-ink/60">{orderRef}</p>
          </div>
        </footer>
      </article>

      <div className={cn("space-y-4", !split && "rise [--i:3]")}>
        {timeline}

        {feedback ? (
          <p
            role={feedback.tone === "error" ? "alert" : "status"}
            className={cn(
              "flex items-start gap-2 rounded-control px-4 py-3 text-[13px] font-medium",
              feedback.tone === "ok" ? "bg-success-soft text-success" : "bg-danger-soft text-danger"
            )}
          >
            <Icon
              name={feedback.tone === "ok" ? "check-circle" : "alert"}
              size={16}
              className="mt-0.5 shrink-0"
            />
            <span className="min-w-0 break-words">{feedback.text}</span>
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5">
          <Button
            variant="secondary"
            size="lg"
            className="col-span-2"
            onClick={() => setShareOpen(true)}
            disabled={busy !== null}
            aria-label="Share receipt as image or PDF"
          >
            <Icon name="share" size={18} />
            Share receipt
          </Button>
          <Button
            variant="ghost"
            className="px-2"
            onClick={() => void handleDownload("pdf")}
            disabled={busy !== null}
          >
            {busy === "download-pdf" ? <Spinner className="h-4 w-4" /> : <Icon name="download" size={18} />}
            Download PDF
          </Button>
          <Button
            variant="ghost"
            className="px-2"
            onClick={() => void handleDownload("image")}
            disabled={busy !== null}
          >
            {busy === "download-image" ? <Spinner className="h-4 w-4" /> : <Icon name="download" size={18} />}
            Save image
          </Button>
        </div>

        {extraActions}

        {onClose ? (
          <Button fullWidth size="lg" onClick={onClose}>
            Done
          </Button>
        ) : null}
      </div>

      {shareOpen ? (
        <ReceiptShareDialog
          receipt={exportInput}
          busy={busy}
          onShareFile={handleShare}
          onDownloadFile={handleDownload}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
    </section>
  );
}

function ReceiptShareDialog({
  receipt,
  busy,
  onShareFile,
  onDownloadFile,
  onClose,
}: {
  receipt: ReceiptExportInput;
  busy: BusyAction;
  onShareFile: (format: "image" | "pdf") => Promise<void>;
  onDownloadFile: (format: "image" | "pdf") => Promise<void>;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      // `close` is queued, so one from a re-run effect can arrive after the reopen.
      if (dialog.open) return;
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

  const encodedRef = encodeURIComponent(receipt.orderRef);

  const formats = [
    { key: "image", title: "Share as image (PNG)", detail: "For WhatsApp, email and social apps" },
    { key: "pdf", title: "Share as PDF", detail: "For email and record keeping" },
  ] as const;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      className="modal-animated m-auto max-h-[90dvh] w-[min(94vw,26rem)] flex-col overflow-hidden rounded-card border border-line bg-card p-0 text-ink shadow-lift open:flex"
    >
      <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h1 id={titleId} className="text-base font-semibold text-ink">
            Share receipt
          </h1>
          <p className="num mt-0.5 truncate text-xs text-ink/65">
            {receipt.orderRef} · {formatNaira(receipt.amount)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close share options"
          className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-full bg-well text-ink hover:bg-info-soft"
        >
          <Icon name="x" size={18} />
        </button>
      </header>

      <div className="space-y-4 overflow-y-auto p-5">
        <div className="space-y-2.5">
          {formats.map((format) => (
            <button
              key={format.key}
              type="button"
              disabled={busy !== null}
              onClick={() => void onShareFile(format.key)}
              className="option-card pressable flex w-full items-center gap-3 p-4 text-left disabled:opacity-55"
            >
              <span className="icon-tile">
                {busy === `share-${format.key}` ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <Icon name="share" size={18} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{format.title}</span>
                <span className="block text-xs text-ink/65">{format.detail}</span>
              </span>
              <Icon name="chevron-right" size={16} className="shrink-0 text-ink/45" />
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2 border-t border-line pt-4">
          <Button
            variant="soft"
            className="max-sm:px-2"
            disabled={busy !== null}
            onClick={() => void onDownloadFile("image")}
          >
            Save PNG
          </Button>
          <Button
            variant="soft"
            className="max-sm:px-2"
            disabled={busy !== null}
            onClick={() => void onDownloadFile("pdf")}
          >
            Save PDF
          </Button>
          <a
            href={`/api/receipts/${encodedRef}?format=html&print=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="pressable inline-flex h-11 items-center justify-center gap-1.5 rounded-control bg-well text-sm font-semibold text-ink hover:bg-info-soft"
          >
            <Icon name="print" size={16} />
            Print
          </a>
        </div>
      </div>
    </dialog>
  );
}

/** Same return arrow as the exported refund receipt. */
function UndoIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="30"
      height="30"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  );
}

function StatementRow({
  label,
  value,
  mono = false,
  className,
}: {
  label: string;
  value: string;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-[13px] text-ink/65">{label}</dt>
      <dd
        className={cn(
          "min-w-0 break-words text-right text-[13px] font-semibold leading-snug",
          mono && "num",
          className ?? "text-ink"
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
      width="100%"
      height="24"
      viewBox="0 0 96 24"
      preserveAspectRatio="none"
      className="block fill-forest"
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
