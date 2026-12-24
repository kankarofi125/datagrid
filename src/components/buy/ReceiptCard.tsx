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
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { barcode, barcodePath } from "@/lib/barcode";
import { STAMP_SIGNS } from "@/lib/brand-colors";
import { cn } from "@/lib/cn";
import { ROOT_DOMAIN } from "@/lib/domains";
import { triggerHaptic } from "@/lib/haptics";
import { formatNaira } from "@/lib/money";
import {
  downloadReceiptFile,
  preloadReceiptAssets,
  shareReceiptFile,
} from "@/lib/receipt-export";
import {
  receiptAmountLabel,
  receiptCells,
  receiptDate,
  receiptStatus,
  startsPinGroup,
  tokenChunks,
  waitingNote,
  type ReceiptCell,
  type ReceiptFacts,
  type TransferIn,
} from "@/lib/receipt-text";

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

/** The top of the ticket takes the colour of what happened, so waiting and trouble cannot be missed. */
const TONES: Record<string, { top: string; text: string; stamp: string }> = {
  success: { top: "forest-card grid-mark", text: "text-success", stamp: "bg-success-bright text-on-brand" },
  warning: { top: "bg-info-soft", text: "text-info", stamp: "bg-info text-card" },
  neutral: { top: "bg-well-2", text: "text-ink", stamp: "bg-ink text-card" },
  danger: { top: "bg-danger-soft", text: "text-danger", stamp: "bg-danger text-card" },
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

  const receipt = useMemo<ReceiptFacts>(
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

  const st = receiptStatus(status);
  const delivered = st.tone === "success";
  const amountLabel = receiptAmountLabel(service, status, Boolean(transferIn));
  const tone = TONES[st.tone] ?? TONES.danger!;
  const note = waitingNote(service, status);
  const tokens = token ? tokenChunks(token) : [];

  const formattedAmount = formatNaira(amount);
  const dotIdx = formattedAmount.lastIndexOf(".");
  const wholeAmount = dotIdx > 0 ? formattedAmount.slice(0, dotIdx) : formattedAmount;
  const fracAmount = dotIdx > 0 ? formattedAmount.slice(dotIdx) : "";

  const cells = receiptCells(receipt, formatNaira);
  const code = useMemo(() => barcode(orderRef), [orderRef]);

  // One solid ticket: white on the page, and a quiet green in a sheet, which is white itself.
  const paper = split ? "bg-card" : "bg-well";
  // Narrow margins in a sheet: the wider the bars, the easier they scan.
  const sides = split ? "px-5 sm:px-7" : "px-5";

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
      const filename = await downloadReceiptFile(receipt, format);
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
      const res = await shareReceiptFile(receipt, format);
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
        "space-y-gutter",
        split && "bento grid-cols-1 items-start space-y-0 lg:grid-cols-12"
      )}
      aria-label={`DataGrid receipt for ${orderRef}`}
    >
      {/* The same ticket as the picture, the PDF and the printed page. Keyed so only a real
          status change pops it again. */}
      <article
        key={st.label}
        // Straight after paying, wait for the "Processing" overlay to fade off.
        className={cn("pop min-w-0 overflow-hidden rounded-card", celebrate && "[--i:5]", paper, split && "lg:col-span-7")}
      >
        <header className={cn("rounded-none border-0 py-5 sm:py-6", sides, tone.top)}>
          <div className="flex items-center justify-between gap-2">
            <BrandLogo variant="lockup" className="text-base sm:text-lg" />
            <p className="text-[13px] text-ink/65">Receipt</p>
          </div>
          <div className="mt-7 flex items-center gap-3">
            <span aria-hidden className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-[13px]", tone.stamp)}>
              <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d={STAMP_SIGNS[st.tone]} />
              </svg>
            </span>
            <div className="min-w-0">
              <p role="status" className={cn("display text-lg sm:text-xl", tone.text)}>
                {st.headline}
              </p>
              <p className="num mt-0.5 text-[13px] text-ink/65">{receiptDate(issuedAt)}</p>
            </div>
          </div>
          <p
            className={cn(
              "num display mt-5 max-w-full whitespace-nowrap text-ink",
              formattedAmount.length > 14
                ? "text-[32px] sm:text-[44px]"
                : formattedAmount.length > 11
                  ? "text-[40px] sm:text-[54px]"
                  : "text-[50px] sm:text-[64px]"
            )}
          >
            {wholeAmount}
            {fracAmount ? <span className="text-[0.55em] text-ink/65">{fracAmount}</span> : null}
          </p>
          <p className="mt-0.5 text-[13px] text-ink/65">{amountLabel}</p>
          <Cells lines={cells.top} className="mt-4 border-t border-line pt-4" large />
          {note ? <p className="mt-4 text-sm leading-relaxed text-ink">{note}</p> : null}
        </header>

        {token ? (
          <section className={cn("amber-card rounded-none border-0 py-5", sides)}>
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-[13px] font-bold text-ink">{tokenLabel}, keep it private</p>
              <Button
                variant="secondary"
                size="sm"
                className="h-11 shrink-0"
                onClick={copyToken}
                data-haptic="selection"
                aria-label={`Copy ${tokenLabel}`}
              >
                <Icon name={copiedToken ? "check" : "copy"} size={16} />
                {copiedToken ? "Copied" : "Copy"}
              </Button>
            </div>
            <div
              className={cn(
                "font-code mt-2 font-bold leading-snug text-ink",
                // One code is read out digit by digit; several pins are a list.
                tokens.length > 1 ? "space-y-0.5 text-[16px] sm:text-[18px]" : "text-[20px] tracking-[0.02em] sm:text-[28px]"
              )}
            >
              {tokens.map((chunks, row) => (
                <p key={row} className={cn(startsPinGroup(chunks[0] ?? "", row) && "pt-3.5")}>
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

        <div className={cn("pb-7 pt-5", sides)}>
          <Cells lines={cells.lines} statusClass={tone.text} />
          {ussdHint && delivered ? (
            <p className="mt-5 rounded-control bg-info-soft px-4 py-3 text-sm text-ink">
              Check your balance: <span className="num font-bold">{ussdHint}</span>
            </p>
          ) : null}
        </div>

        {/* The stub: the reference, for scanners and for people. */}
        <footer className="relative">
          <span aria-hidden className={cn("tear absolute inset-x-0 top-0 z-10 -translate-y-1/2", split ? "bg-canvas" : "bg-card")} />
          {/* Light in dark mode too: a scanner cannot read light bars on a dark ground. */}
          <div data-theme="light" className={cn("pb-5 pt-7 text-ink sm:pb-6", sides, paper)}>
            {code ? (
              <svg
                viewBox={`0 0 ${code.width} 40`}
                preserveAspectRatio="none"
                role="img"
                aria-label={`Barcode of ${orderRef}`}
                className="block h-[72px] w-full fill-ink sm:h-[84px]"
              >
                <path d={barcodePath(code, 40)} />
              </svg>
            ) : null}
            <div className="flex items-center justify-between gap-2 pt-1.5">
              <p className="font-code min-w-0 break-all text-[15px] font-bold tracking-[0.03em] sm:text-[17px]">
                <span className="sr-only">Reference </span>
                {orderRef}
              </p>
              <button
                type="button"
                onClick={copyRef}
                data-haptic="selection"
                aria-label="Copy transaction reference"
                className="pressable -mr-2.5 grid h-11 w-11 shrink-0 place-items-center rounded-control text-ink/65 hover:bg-well-2 hover:text-ink"
              >
                <Icon name={copiedRef ? "check" : "copy"} size={18} className={copiedRef ? "text-success" : undefined} />
              </button>
              <span className="sr-only" role="status">
                {copiedRef ? "Reference copied" : ""}
              </span>
            </div>
            <p className="flex flex-wrap justify-between gap-x-4 text-xs leading-relaxed text-ink/65">
              <span>Need help? Send us this receipt.</span>
              <span className="font-semibold text-ink">{ROOT_DOMAIN}</span>
            </p>
          </div>
        </footer>
      </article>

      <div className={cn("min-w-0 space-y-gutter", split ? "lg:col-span-5" : "rise [--i:3]")}>
        {timeline}

        {feedback ? (
          <p
            role={feedback.tone === "error" ? "alert" : "status"}
            className={cn(
              "flex items-start gap-2 rounded-[18px] px-4 py-3 text-[13px] font-semibold",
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

        <div className={cn("space-y-2", split && "surface p-4")}>
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            onClick={() => setShareOpen(true)}
            disabled={busy !== null}
            aria-label="Share receipt as image or PDF"
          >
            <Icon name="share" size={18} />
            Share receipt
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="soft"
              className="px-2"
              onClick={() => void handleDownload("pdf")}
              disabled={busy !== null}
            >
              {busy === "download-pdf" ? <Spinner className="h-4 w-4" /> : <Icon name="download" size={18} />}
              Download PDF
            </Button>
            <Button
              variant="soft"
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
      </div>

      {shareOpen ? (
        <ReceiptShareDialog
          receipt={receipt}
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
  receipt: ReceiptFacts;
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
      className="modal-animated m-auto max-h-[90dvh] w-[min(94vw,26rem)] flex-col overflow-hidden rounded-card border border-(--float-line) bg-card p-0 text-ink shadow-lift open:flex"
    >
      <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h1 id={titleId} className="text-lg font-bold tracking-[-0.02em] text-ink">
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
          className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-control bg-well text-ink hover:bg-well-2"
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
              <span className="icon-tile bg-card">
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
            className="pressable inline-flex h-11 items-center justify-center gap-1.5 rounded-control bg-well text-sm font-semibold text-ink hover:bg-well-2"
          >
            <Icon name="print" size={16} />
            Print
          </a>
        </div>
      </div>
    </dialog>
  );
}

/** Facts in two columns, the label above; a line of one cell takes the whole width. */
function Cells({
  lines,
  className,
  statusClass,
  large = false,
}: {
  lines: ReceiptCell[][];
  className?: string;
  statusClass?: string;
  large?: boolean;
}) {
  return (
    <dl className={cn("grid grid-cols-2 gap-x-4 gap-y-4", className)}>
      {lines.flatMap((line) =>
        line.map((cell) => (
          <div key={cell.label} className={cn("min-w-0", line.length === 1 && "col-span-2")}>
            <dt className="text-xs text-ink/65">{cell.label}</dt>
            <dd
              className={cn(
                "num mt-0.5 break-words font-bold leading-snug",
                large ? "text-base sm:text-lg" : "text-sm sm:text-[15px]",
                cell.label === "Status" && statusClass ? statusClass : "text-ink"
              )}
            >
              {cell.value}
            </dd>
          </div>
        ))
      )}
    </dl>
  );
}
