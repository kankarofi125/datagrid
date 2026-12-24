"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import {
  downloadReceiptFile,
  preloadReceiptAssets,
  shareReceiptFile,
  type ReceiptExportInput,
} from "@/lib/receipt-export";

const ACTION =
  "pressable inline-flex min-h-11 items-center gap-1.5 rounded-control px-3.5 text-[13px] font-semibold lg:min-h-9";
const OUTLINE =
  "border border-line-strong bg-card text-ink hover:border-forest/40 hover:bg-well disabled:cursor-not-allowed disabled:border-line disabled:bg-well disabled:text-ink/45";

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
        className={cn(ACTION, "bg-forest text-white hover:bg-forest-3")}
      >
        <Icon name="download" size={16} />
        Download PDF
      </a>
      <button
        type="button"
        onClick={() => void saveImage()}
        disabled={busy !== null}
        className={cn(ACTION, OUTLINE)}
      >
        <Icon name="receipt" size={16} />
        {busy === "image" ? "Saving…" : "Save image"}
      </button>
      <button
        type="button"
        onClick={() => void shareImage()}
        disabled={busy !== null}
        className={cn(ACTION, OUTLINE)}
      >
        <Icon name="share" size={16} />
        {busy === "share" ? "Preparing…" : "Share PNG"}
      </button>
      <a
        href={`/api/receipts/${encodedRef}?format=html`}
        target="_blank"
        rel="noreferrer"
        className={cn(ACTION, OUTLINE)}
      >
        <Icon name="print" size={16} />
        View or print
      </a>
    </div>
  );
}
