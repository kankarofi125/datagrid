"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  downloadIdentitySlip,
  printIdentitySlip,
  shareIdentitySlip,
  type IdentitySlipData,
  type SlipTemplate,
} from "@/lib/identity-slip-export";
import { buildBarcodeWeights } from "@/lib/receipt-export";
import { formatNigeriaDateTime } from "@/lib/time";

function formatGroupedDigits(raw: string, code: string): string {
  const clean = raw.replace(/\s+/g, "");
  if (!clean) return "—";
  if (code === "NIN_VERIFY" || code === "NIN_TIN" || code === "BVN_VERIFY") {
    const d = clean.replace(/\D/g, "");
    if (d.length <= 4) return d;
    if (d.length <= 7) return `${d.slice(0, 4)} ${d.slice(4)}`;
    return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7, 11)}`;
  }
  return clean.toUpperCase();
}

function ModalBarcode({ seed }: { seed: string }) {
  const weights = useMemo(() => buildBarcodeWeights(seed, 30), [seed]);
  return (
    <div className="flex h-6 items-end gap-[1.5px]" aria-hidden>
      {weights.map((w, i) => (
        <span
          key={i}
          className="h-full rounded-[0.5px] bg-[#0a2319]/85"
          style={{ width: `${w * 1.35}px` }}
        />
      ))}
    </div>
  );
}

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
  const showingPremium = supportsPremium && template === "premium";

  const copyIdValue =
    slip?.record.tin ||
    slip?.record.nin ||
    slip?.record.bvn ||
    slip?.record.rcNumber ||
    slip?.record.vehicleNumber ||
    "";

  const copyIdLabel = slip?.record.tin
    ? "TIN"
    : slip?.record.nin
      ? "NIN"
      : slip?.record.bvn
        ? "BVN"
        : slip?.record.rcNumber
          ? "RC/BN"
          : "ID";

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
          className="flex max-h-[min(92dvh,calc(100dvh-12px))] w-full flex-col overflow-hidden rounded-t-[26px] border border-ink/[0.1] bg-[#f7f6f2] shadow-[0_-12px_48px_-12px_rgba(4,28,19,0.45)] sm:max-h-[min(90dvh,840px)] sm:rounded-[26px]"
          style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        >
          {/* Sticky Header */}
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-ink/[0.08] bg-white px-4 pb-3.5 pt-4 sm:px-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    "font-mono-num inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider",
                    !slip.verified
                      ? "bg-danger/10 text-danger"
                      : slip.sandboxMode
                        ? "bg-amber-100 text-amber-800"
                        : "bg-green/12 text-green"
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      !slip.verified
                        ? "bg-danger"
                        : slip.sandboxMode
                          ? "bg-amber-500"
                          : "bg-green"
                    )}
                  />
                  {!slip.verified
                    ? "Record Not Found"
                    : slip.sandboxMode
                      ? "Verified · Sandbox"
                      : "Verified Slip"}
                </span>
                {slip.verified && (
                  <span className="font-mono-num rounded-full bg-ink/[0.05] px-2 py-0.5 text-[9.5px] font-semibold text-ink/60">
                    {fromVault ? "Free Reprint · Vault" : "Saved to History"}
                  </span>
                )}
              </div>

              <h1
                id={titleId}
                className="mt-1.5 truncate text-[17px] font-bold tracking-[-0.02em] text-ink"
              >
                {slip.serviceName}
              </h1>
              <p className="font-mono-num mt-0.5 text-[10.5px] text-ink/50">
                {slip.orderRef} · {formatNigeriaDateTime(slip.issuedAt)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close slip modal"
              className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/[0.1] bg-[#f7f6f2] text-ink/70 transition hover:border-ink/25 hover:bg-white hover:text-ink"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden
              >
                <path
                  d="M4 4l8 8M12 4l-8 8"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            {!slip.verified ? (
              <div className="rounded-2xl border border-danger/25 bg-white p-4 text-sm text-danger">
                <p className="font-semibold">
                  No matching record found in the official registry.
                </p>
                <p className="mt-1 text-xs text-ink/65">
                  Double-check the identifier you entered. Reference:{" "}
                  <span className="font-mono-num font-semibold text-ink">
                    {slip.orderRef}
                  </span>
                </p>
              </div>
            ) : (
              <>
                {/* Template Switcher (`ID Card | Full Slip`) for NIN channels */}
                {supportsPremium && (
                  <div className="flex justify-center">
                    <div
                      role="tablist"
                      aria-label="Slip template"
                      className="inline-flex rounded-xl border border-ink/[0.09] bg-white p-1 shadow-[0_2px_8px_-6px_rgba(6,28,20,0.2)]"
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
                          aria-selected={template === tpl}
                          onClick={() => onTemplateChange(tpl)}
                          className={cn(
                            "rounded-[9px] px-4 py-1.5 text-xs font-semibold transition",
                            template === tpl
                              ? "bg-[#083826] text-white shadow-[0_4px_12px_-6px_rgba(8,56,38,0.75)]"
                              : "text-ink/62 hover:text-ink"
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Visual Slip Preview */}
                {showingPremium ? (
                  <article className="relative overflow-hidden rounded-[20px] border border-ink/[0.11] bg-gradient-to-br from-[#ffffff] via-[#fdfcf9] to-[#f2f0e8] p-4 shadow-[0_14px_30px_-20px_rgba(6,28,20,0.3)]">
                    <div className="flex items-start gap-3.5">
                      {/* Portrait */}
                      <div className="h-[104px] w-[84px] shrink-0 overflow-hidden rounded-[13px] border border-ink/[0.1] bg-[#e9eeeb] shadow-xs">
                        {slip.record.photoDataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={slip.record.photoDataUrl}
                            alt={slip.subjectName || "Verified portrait"}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center bg-gradient-to-b from-[#e4ece7] to-[#d6e2db] font-bold text-[#0b3e2b]">
                            {(slip.subjectName || "ID")
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((p) => p[0] || "")
                              .join("")
                              .toUpperCase()}
                          </div>
                        )}
                      </div>

                      {/* Biodata */}
                      <div className="min-w-0 flex-1 space-y-2">
                        <div>
                          <p className="text-[9.5px] font-medium uppercase tracking-wider text-ink/45">
                            Surname
                          </p>
                          <p className="truncate text-[15px] font-bold uppercase tracking-tight text-ink">
                            {slip.record.surname ||
                              slip.subjectName?.split(" ").slice(-1)[0] ||
                              "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[9.5px] font-medium uppercase tracking-wider text-ink/45">
                            Given Names
                          </p>
                          <p className="truncate text-[13px] font-bold uppercase tracking-tight text-ink/90">
                            {[slip.record.firstName, slip.record.middleName]
                              .filter(Boolean)
                              .join(" ") ||
                              slip.subjectName ||
                              "—"}
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <p className="text-[9px] font-medium uppercase tracking-wider text-ink/45">
                              DOB
                            </p>
                            <p className="font-mono-num text-[11.5px] font-semibold text-ink/85">
                              {slip.record.dateOfBirth || "—"}
                            </p>
                          </div>
                          <div>
                            <p className="text-[9px] font-medium uppercase tracking-wider text-ink/45">
                              Gender
                            </p>
                            <p className="text-[11.5px] font-semibold text-ink/85">
                              {slip.record.gender || "—"}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Prominent NIN Strip + Copy */}
                    <div className="mt-3.5 flex items-center justify-between gap-2 rounded-[14px] border border-green/20 bg-[#f4f8f5] px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="font-mono-num text-[9px] font-bold uppercase tracking-[0.14em] text-green">
                          National Identification Number (NIN)
                        </p>
                        <p className="font-mono-num mt-0.5 text-[18px] font-bold tracking-[0.07em] text-ink">
                          {formatGroupedDigits(
                            slip.record.nin || "",
                            "NIN_VERIFY"
                          )}
                        </p>
                      </div>
                      {slip.record.nin && (
                        <button
                          type="button"
                          onClick={() => copyValue("nin", slip.record.nin!)}
                          className="pressable shrink-0 rounded-full border border-green/25 bg-white px-3 py-1 text-[11px] font-semibold text-green"
                        >
                          {copiedKey === "nin" ? "Copied ✓" : "Copy"}
                        </button>
                      )}
                    </div>

                    {/* Barcode & Verified pill */}
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <ModalBarcode seed={slip.reference || slip.orderRef} />
                      <span className="font-mono-num inline-flex items-center gap-1 rounded-full bg-green px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider text-white">
                        ✓ {slip.sandboxMode ? "Sandbox" : "Verified"}
                      </span>
                    </div>
                  </article>
                ) : (
                  <article className="space-y-3 rounded-[20px] border border-ink/[0.1] bg-white p-4 shadow-[0_14px_30px_-20px_rgba(6,28,20,0.22)]">
                    {/* Subject Header */}
                    <div className="flex items-center gap-3 rounded-[14px] border border-ink/[0.07] bg-[#f7f6f2] p-3">
                      {slip.record.photoDataUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={slip.record.photoDataUrl}
                          alt={slip.subjectName || "Verified portrait"}
                          className="h-14 w-12 shrink-0 rounded-xl border border-ink/10 object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-mono-num text-[9.5px] font-bold uppercase tracking-[0.14em] text-green">
                          Verified Subject
                        </p>
                        <p className="mt-0.5 truncate text-[15px] font-bold text-ink">
                          {slip.subjectName ||
                            slip.record.fullName ||
                            slip.record.companyName ||
                            "Verified Record"}
                        </p>
                        {copyIdValue && (
                          <div className="mt-1 flex items-center gap-2">
                            <span className="font-mono-num text-[11.5px] font-semibold text-ink/70">
                              {copyIdLabel}: {copyIdValue}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyValue("id", copyIdValue)}
                              className="pressable rounded-full border border-green/25 bg-green/[0.07] px-2 py-0.5 text-[10px] font-semibold text-green"
                            >
                              {copiedKey === "id" ? "Copied ✓" : "Copy"}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Verified Fields Grid */}
                    {slip.record.fields.length > 0 && (
                      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {slip.record.fields.map((f) => (
                          <div
                            key={`${f.label}-${f.value}`}
                            className="rounded-xl border border-ink/[0.07] bg-[#fbfaf7] px-3 py-2"
                          >
                            <dt className="font-mono-num text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink/48">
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
                    {slip.record.directors && slip.record.directors.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="font-mono-num text-[9.5px] font-bold uppercase tracking-[0.14em] text-ink/50">
                          Registered Directors ({slip.record.directors.length})
                        </p>
                        <ul className="divide-y divide-ink/[0.06] overflow-hidden rounded-xl border border-ink/[0.08] bg-[#fbfaf7]">
                          {slip.record.directors.map((d, idx) => (
                            <li
                              key={`${d.name}-${idx}`}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-ink">
                                  {d.name}
                                </p>
                                {d.address && (
                                  <p className="truncate text-[10.5px] text-ink/52">
                                    {d.address}
                                  </p>
                                )}
                              </div>
                              <span className="font-mono-num shrink-0 rounded-full bg-green/10 px-2 py-0.5 text-[9.5px] font-semibold text-green">
                                {d.role}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </article>
                )}

                <p className="text-center text-[11px] text-ink/52">
                  Stored securely in your{" "}
                  <span className="font-semibold text-ink/75">
                    Saved Retrievals
                  </span>{" "}
                  — come back anytime to reprint or re-save for free.
                </p>
              </>
            )}

            {exportNote && (
              <p
                className="rounded-xl bg-green/[0.09] px-3 py-2 text-center text-xs font-semibold text-green"
                role="status"
              >
                {exportNote}
              </p>
            )}
          </div>

          {/* Sticky Thumb-Friendly Action Bar */}
          {slip.verified && (
            <div className="shrink-0 space-y-2 border-t border-ink/[0.08] bg-white px-4 py-3.5 sm:px-5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={Boolean(exportBusy)}
                  onClick={handlePrint}
                  className="pressable inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#083826] via-[#0d4a33] to-[#083826] px-4 text-[13px] font-bold text-white shadow-[0_12px_24px_-14px_rgba(7,45,32,0.85)] transition hover:brightness-110 disabled:opacity-55"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <polyline points="6 9 6 2 18 2 18 9" />
                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                    <rect x="6" y="14" width="12" height="8" />
                  </svg>
                  <span>{exportBusy === "print" ? "Preparing…" : "Print Slip"}</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(exportBusy)}
                  onClick={() => handleExport("download", "pdf")}
                  className="pressable inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-ink/[0.12] bg-[#f7f6f2] px-4 text-[13px] font-bold text-ink transition hover:border-green/45 hover:bg-white hover:text-green disabled:opacity-55"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                  </svg>
                  <span>
                    {exportBusy === "download-pdf" ? "Saving…" : "Download PDF"}
                  </span>
                </button>
              </div>

              {/* Strictly PNG / PDF File Actions — zero plain-text sharing */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={Boolean(exportBusy)}
                  onClick={() => handleExport("download", "image")}
                  className="pressable inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-ink/[0.1] bg-white px-2 text-[11.5px] font-semibold text-ink/80 transition hover:border-green/45 hover:text-green disabled:opacity-50"
                >
                  <span>
                    {exportBusy === "download-image" ? "PNG…" : "Save PNG"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportBusy)}
                  onClick={() => handleExport("share", "image")}
                  className="pressable inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-ink/[0.1] bg-white px-2 text-[11.5px] font-semibold text-ink/80 transition hover:border-green/45 hover:text-green disabled:opacity-50"
                >
                  <span>
                    {exportBusy === "share-image" ? "Sharing…" : "Share Image"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportBusy)}
                  onClick={() => handleExport("share", "pdf")}
                  className="pressable inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-ink/[0.1] bg-white px-2 text-[11.5px] font-semibold text-ink/80 transition hover:border-green/45 hover:text-green disabled:opacity-50"
                >
                  <span>
                    {exportBusy === "share-pdf" ? "Sharing…" : "Share PDF"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
