"use client";

import { useEffect, useState } from "react";
import {
  downloadReceiptFile,
  preloadReceiptAssets,
  shareReceiptFile,
  type ReceiptExportInput,
} from "@/lib/receipt-export";

export function AdminReceiptActions({
  receipt,
}: {
  receipt: ReceiptExportInput;
}) {
  const [busy, setBusy] = useState<"image" | "pdf" | "share" | null>(null);
  const encodedRef = encodeURIComponent(receipt.orderRef);

  useEffect(() => {
    preloadReceiptAssets();
  }, []);

  async function saveImage() {
    if (busy) return;
    setBusy("image");
    try {
      await downloadReceiptFile(receipt, "image");
    } finally {
      setBusy(null);
    }
  }

  async function shareImage() {
    if (busy) return;
    setBusy("share");
    try {
      await shareReceiptFile(receipt, "image");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={`/api/receipts/${encodedRef}?format=pdf`}
        className="pressable inline-flex min-h-9 items-center rounded-xl bg-[#072d20] px-3.5 text-xs font-semibold text-white transition hover:bg-[#0e4230] lg:text-[13px]"
      >
        Download PDF
      </a>
      <button
        type="button"
        onClick={() => void saveImage()}
        disabled={busy !== null}
        className="pressable inline-flex min-h-9 items-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink/75 transition hover:border-green/35 hover:text-green disabled:opacity-50 lg:text-[13px]"
      >
        {busy === "image" ? "Saving…" : "Save Image"}
      </button>
      <button
        type="button"
        onClick={() => void shareImage()}
        disabled={busy !== null}
        className="pressable inline-flex min-h-9 items-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink/75 transition hover:border-green/35 hover:text-green disabled:opacity-50 lg:text-[13px]"
      >
        {busy === "share" ? "Preparing…" : "Share PNG"}
      </button>
      <a
        href={`/api/receipts/${encodedRef}?format=html`}
        target="_blank"
        rel="noreferrer"
        className="pressable inline-flex min-h-9 items-center rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink/75 transition hover:border-green/35 hover:text-green lg:text-[13px]"
      >
        View / Print
      </a>
    </div>
  );
}
