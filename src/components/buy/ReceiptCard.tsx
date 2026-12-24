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
import { cn } from "@/lib/cn";
import { triggerHaptic } from "@/lib/haptics";
import { formatNaira } from "@/lib/money";
import {
  downloadReceiptFile,
  preloadReceiptAssets,
  shareReceiptFile,
} from "@/lib/receipt-export";
import {
  receiptAmountLabel,
  receiptDate,
  receiptRows,
  receiptStatus,
  receiptSummary,
  tokenChunks,
  waitingNote,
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

/** The top tile takes the colour of what happened, so waiting and trouble cannot be missed. */
const TONES: Record<string, { tile: string; text: string }> = {
  success: { tile: "forest-card grid-mark", text: "text-success" },
  warning: { tile: "bg-info-soft", text: "text-info" },
  neutral: { tile: "bg-well-2", text: "text-ink" },
  danger: { tile: "bg-danger-soft", text: "text-danger" },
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

  const summaryLine = receiptSummary(receipt);

  // On the page the details are tiles of their own; in a sheet, which is already white, quiet wells.
  const tile = split ? "surface" : "rounded-card bg-well";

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
      <article className={cn("min-w-0 space-y-gutter", split && "lg:col-span-7")}>
        {/* Keyed so only a real status change pops it again. */}
        <header
          key={st.label}
          // Straight after paying, wait for the "Processing" overlay to fade off.
          className={cn("pop rounded-card p-5 sm:p-6", celebrate && "[--i:5]", tone.tile)}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <BrandLogo variant="lockup" className="text-base" />
            <p className="num text-xs text-ink/65">{receiptDate(issuedAt)}</p>
          </div>
          <div className="mt-6 flex items-center gap-2.5">
            <span
              aria-hidden
              className={cn(
                "grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-card",
                tone.text
              )}
            >
              {st.tone === "neutral" ? (
                <UndoIcon />
              ) : (
                <Icon name={delivered ? "check" : st.tone === "warning" ? "clock" : "x"} size={18} strokeWidth={3} />
              )}
            </span>
            <p role="status" className={cn("display text-xl", tone.text)}>
              {st.headline}
            </p>
          </div>
          <p
            className={cn(
              "num display mt-3 max-w-full whitespace-nowrap text-ink",
              formattedAmount.length > 14
                ? "text-[32px] sm:text-[44px]"
                : formattedAmount.length > 11
                  ? "text-[40px] sm:text-[52px]"
                  : "text-[48px] sm:text-[60px]"
            )}
          >
            {wholeAmount}
            {fracAmount ? <span className="text-[0.55em] text-ink/65">{fracAmount}</span> : null}
          </p>
          <p className="text-[13px] text-ink/65">{amountLabel}</p>
          {summaryLine ? (
            <p className="mt-3 break-words text-base font-bold text-ink">{summaryLine}</p>
          ) : null}
          {note ? <p className="mt-3 text-sm leading-relaxed text-ink">{note}</p> : null}
        </header>

        {token ? (
          <section className={cn("p-5", tile)}>
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-[13px] font-semibold text-ink/72">{tokenLabel === "TOKEN" ? "Token" : tokenLabel} · keep private</p>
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
                "font-code mt-3 font-bold leading-snug text-ink",
                // One code is read out digit by digit; several pins are a list.
                tokens.length > 1 ? "space-y-0.5 text-[16px] sm:text-[18px]" : "text-[20px] tracking-[0.02em] sm:text-[28px]"
              )}
            >
              {tokens.map((chunks, row) => (
                // Each serial starts a new group, so it stays with its own pin.
                <p key={row} className={cn(row > 0 && /^\s*serial/i.test(chunks[0] ?? "") && "pt-3.5")}>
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

        {ussdHint && delivered ? (
          <p className="rounded-card bg-info-soft px-5 py-4 text-sm text-ink">
            Check your balance: <span className="num font-bold">{ussdHint}</span>
          </p>
        ) : null}

        {/* The full page (split) already rises as a whole. */}
        <div className={cn("px-5 py-2", tile, !split && "rise [--i:2]")}>
          <dl className="divide-y divide-line">
            <div className="flex items-center justify-between gap-3 py-0.5">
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
            {receiptRows(receipt, formatNaira)
              .filter((row) => row.label !== "Reference")
              .map((row) => (
                <StatementRow
                  key={row.label}
                  label={row.label}
                  value={row.value}
                  className={row.label === "Status" ? tone.text : undefined}
                />
              ))}
          </dl>
        </div>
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

/** Same return arrow as the exported refund receipt. */
function UndoIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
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
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-[13px] text-ink/65">{label}</dt>
      <dd
        className={cn(
          "num min-w-0 break-words text-right text-[13px] font-semibold leading-snug",
          className ?? "text-ink"
        )}
      >
        {value}
      </dd>
    </div>
  );
}
