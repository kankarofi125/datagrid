"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IdentityPreview } from "@/components/services/IdentityPreview";
import { SlipActions, SlipTemplateSwitch } from "@/components/services/SlipActions";
import { Icon } from "@/components/ui/Icon";
import {
  downloadIdentitySlip,
  printIdentitySlip,
  shareIdentitySlip,
  type IdentitySlipData,
  type SlipTemplate,
} from "@/lib/identity-slip-export";
import { formatNigeriaDateTime } from "@/lib/time";

export function IdentitySlipModal({
  open,
  slip,
  template,
  onTemplateChange,
  onClose,
  fromVault = false,
}: {
  open: boolean;
  slip: IdentitySlipData | null;
  template: SlipTemplate;
  onTemplateChange: (tpl: SlipTemplate) => void;
  onClose: () => void;
  fromVault?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Sync native <dialog>.showModal() / .close() cleanly with React state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && slip) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          /* ignore already-open edge */
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, slip]);

  // Safari fallback for `closedby="any"` light-dismiss (requires both pointerdown & pointerup outside surface)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === "undefined") return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutsideSurface = (e: PointerEvent) => {
      const box = (surfaceRef.current || dialog).getBoundingClientRect();
      return (
        e.clientX < box.left ||
        e.clientX > box.right ||
        e.clientY < box.top ||
        e.clientY > box.bottom
      );
    };

    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutsideSurface(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutsideSurface(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(
        () => setCopiedKey((curr) => (curr === key ? null : curr)),
        1600
      );
    } catch {
      /* ignore */
    }
  }

  async function handlePrint() {
    if (!slip || exportBusy) return;
    setExportBusy("print");
    setExportNote(null);
    try {
      const outcome = await printIdentitySlip(slip, template);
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
    if (!slip || exportBusy) return;
    const key = `${action}-${format}`;
    setExportBusy(key);
    setExportNote(null);
    try {
      if (action === "download") {
        const filename = await downloadIdentitySlip(slip, template, format);
        setExportNote(`Saved ${filename}`);
      } else {
        const res = await shareIdentitySlip(slip, template, format);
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

  const supportsPremium =
    slip != null &&
    (slip.serviceCode === "NIN_VERIFY" || slip.serviceCode === "NIN_PHONE");

  const closedByProps = { closedby: "any" } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      {...closedByProps}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        setExportNote(null);
        onClose();
      }}
      className="dg-slip-modal"
    >
      {slip && (
        <div
          ref={surfaceRef}
          className="flex max-h-[min(92dvh,calc(100dvh-12px))] w-full flex-col overflow-hidden rounded-t-sheet border border-(--float-line) bg-canvas text-ink shadow-lift sm:max-h-[min(90dvh,840px)] sm:rounded-card"
          style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        >
          <div className="flex shrink-0 items-start justify-between gap-3 bg-card px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <h2 id={titleId} className="truncate text-lg font-bold tracking-[-0.02em]">
                {slip.serviceName}
              </h2>
              <p className="num mt-0.5 text-xs text-ink/65">
                {slip.orderRef} · {formatNigeriaDateTime(slip.issuedAt)}
              </p>
              {slip.verified && (
                <p className="mt-0.5 text-xs font-medium text-success">
                  {fromVault ? "Reopened from history, no charge" : "Saved to your history"}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close slip"
              className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-control bg-well hover:bg-well-2"
            >
              <Icon name="x" size={18} />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            {!slip.verified ? (
              <div className="rounded-card bg-danger-soft p-4 text-sm text-danger">
                <p className="flex items-center gap-2 font-semibold">
                  <Icon name="alert" size={16} />
                  No matching record found
                </p>
                <p className="mt-1 text-ink/72">
                  Check the number you entered and try again. Reference:{" "}
                  <span className="num font-semibold text-ink">{slip.orderRef}</span>
                </p>
              </div>
            ) : (
              <>
                {supportsPremium && (
                  <div className="surface p-1.5">
                    <SlipTemplateSwitch template={template} onChange={onTemplateChange} />
                  </div>
                )}
                <IdentityPreview
                  slip={slip}
                  serviceName={slip.serviceName}
                  serviceCode={slip.serviceCode}
                  identifierPreview=""
                  template={template}
                  copiedKey={copiedKey}
                  onCopy={copyValue}
                />
              </>
            )}
            {exportNote && (
              <p role="status" className="rounded-control bg-info-soft px-3 py-2.5 text-center text-[13px] font-medium text-info">
                {exportNote}
              </p>
            )}
          </div>

          {slip.verified && (
            <div className="shrink-0 bg-card px-4 py-3.5 sm:px-5">
              <SlipActions busy={exportBusy} onPrint={handlePrint} onExport={handleExport} />
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
