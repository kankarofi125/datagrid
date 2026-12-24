"use client";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { SlipTemplate } from "@/lib/identity-slip-export";

export function SlipTemplateSwitch({
  template,
  onChange,
}: {
  template: SlipTemplate;
  onChange: (tpl: SlipTemplate) => void;
}) {
  return (
    <div role="tablist" aria-label="Slip layout" className="segmented flex w-full">
      {(
        [
          ["premium", "Summary card"],
          ["standard", "Full report"],
        ] as const
      ).map(([tpl, label]) => (
        <button key={tpl} type="button" role="tab" aria-selected={template === tpl} onClick={() => onChange(tpl)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Print, download and share buttons for a lookup report. */
export function SlipActions({
  busy,
  disabled = false,
  onPrint,
  onExport,
}: {
  busy: string | null;
  disabled?: boolean;
  onPrint: () => void;
  onExport: (action: "download" | "share", format: "image" | "pdf") => void;
}) {
  const off = disabled || Boolean(busy);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" disabled={off} onClick={onPrint}>
          <Icon name="print" size={16} />
          {busy === "print" ? "Preparing…" : "Print"}
        </Button>
        <Button variant="soft" disabled={off} onClick={() => onExport("download", "pdf")}>
          <Icon name="download" size={16} />
          {busy === "download-pdf" ? "Saving…" : "Download PDF"}
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ["download", "image", "Save PNG"],
            ["share", "image", "Share image"],
            ["share", "pdf", "Share PDF"],
          ] as const
        ).map(([action, format, label]) => (
          <Button
            key={label}
            variant="soft"
            className="px-1.5 text-xs max-sm:gap-1"
            disabled={off}
            onClick={() => onExport(action, format)}
          >
            {busy === `${action}-${format}` ? "Working…" : label}
          </Button>
        ))}
      </div>
    </div>
  );
}
