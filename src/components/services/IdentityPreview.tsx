"use client";

import { BrandLogo } from "@/components/brand/BrandLogo";
import { Icon } from "@/components/ui/Icon";
import { formatGroupedDigits } from "@/components/services/identity-meta";
import { cn } from "@/lib/cn";
import type { IdentitySlipData, SlipTemplate } from "@/lib/identity-slip-export";

/** The number a result is about, with its label. */
export function primaryNumber(slip: IdentitySlipData | null) {
  if (!slip?.verified) return null;
  const r = slip.record;
  if (r.tin) return { label: "TIN", value: r.tin };
  if (r.nin) return { label: "NIN", value: r.nin };
  if (r.bvn) return { label: "BVN", value: r.bvn };
  if (r.rcNumber) return { label: "RC/BN", value: `${r.companyType || "RC"}${r.rcNumber}` };
  if (r.vehicleNumber) return { label: "Plate", value: r.vehicleNumber };
  return null;
}

/**
 * DataGrid-branded lookup report (before and after a check).
 * Deliberately plain: it must never look like a government-issued card.
 */
export function IdentityPreview({
  slip,
  serviceName,
  serviceCode,
  identifierPreview,
  template,
  copiedKey,
  onCopy,
}: {
  slip: IdentitySlipData | null;
  serviceName: string;
  serviceCode: string;
  identifierPreview: string;
  template: SlipTemplate;
  copiedKey: string | null;
  onCopy: (key: string, value: string) => void;
}) {
  const code = slip?.serviceCode || serviceCode;
  const verified = Boolean(slip?.verified);
  const isNin = code === "NIN_VERIFY" || code === "NIN_PHONE";
  const showDetails = verified && !(isNin && template === "premium");
  const record = slip?.record;
  const number = primaryNumber(slip);
  const name = slip
    ? slip.subjectName ||
      record?.fullName ||
      record?.companyName ||
      [record?.firstName, record?.middleName, record?.surname].filter(Boolean).join(" ") ||
      "—"
    : null;
  const isPerson = code !== "CAC_CHECK" && code !== "VEHICLE_PLATE";

  return (
    <div className="space-y-3">
      <article className="navy-card min-w-0 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BrandLogo variant="lockup" tone="inverse" />
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full bg-card/10 px-2.5 py-1 text-xs font-semibold",
              !slip ? "text-steel-light" : !verified ? "text-danger-bright" : slip.sandboxMode ? "text-warning-bright" : "text-success-bright"
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {!slip ? "Preview" : !verified ? "Not found" : slip.sandboxMode ? "Test result" : "Verified"}
          </span>
        </div>

        <p className="mt-5 text-xs text-steel-light">
          Lookup report · {slip?.serviceName || serviceName}
        </p>

        <div className="mt-3 flex items-center gap-4">
          {isPerson && (
            <div className="grid h-24 w-20 shrink-0 place-items-center overflow-hidden rounded-control bg-navy-3 text-steel-light">
              {record?.photoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={record.photoDataUrl} alt={name || "Verified portrait"} className="h-full w-full object-cover" />
              ) : (
                <Icon name="user" size={30} />
              )}
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <p className={cn("break-words text-lg font-semibold leading-6", !name && "text-steel-light")}>
              {name || "Name appears here"}
            </p>
            {isPerson && (
              <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
                <div>
                  <dt className="text-steel-light">Date of birth</dt>
                  <dd className="num text-sm font-semibold">{record?.dateOfBirth || "—"}</dd>
                </div>
                <div>
                  <dt className="text-steel-light">Gender</dt>
                  <dd className="text-sm font-semibold">{record?.gender || "—"}</dd>
                </div>
              </dl>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-white/12 pt-4">
          <div className="min-w-0">
            <p className="text-xs text-steel-light">{number?.label || (slip ? "Reference" : "You are checking")}</p>
            <p className="num break-all text-2xl font-bold tracking-wide">
              {number
                ? number.label === "NIN" || number.label === "BVN"
                  ? formatGroupedDigits(number.value, code === "NIN_PHONE" ? "NIN_VERIFY" : code)
                  : number.value
                : slip
                  ? slip.orderRef
                  : identifierPreview}
            </p>
          </div>
          {number && (
            <button
              type="button"
              onClick={() => onCopy(number.label, number.value)}
              className="pressable inline-flex h-11 items-center gap-1.5 rounded-control border border-white/20 bg-white/8 px-3 text-[13px] font-semibold hover:bg-white/16"
            >
              <Icon name={copiedKey === number.label ? "check" : "copy"} size={15} />
              {copiedKey === number.label ? "Copied" : "Copy"}
            </button>
          )}
        </div>

        <p className="mt-4 text-[11px] leading-4 text-steel-light">
          DataGrid lookup result. Not a government-issued ID.
        </p>
      </article>

      {showDetails && record && (
        <>
          {record.fields.length > 0 && (
            <dl className="grid grid-cols-1 gap-x-5 rounded-control border border-line bg-card px-4 py-1 sm:grid-cols-2">
              {record.fields.map((f) => (
                <div key={`${f.label}-${f.value}`} className="min-w-0 border-b border-line py-2.5 last:border-b-0">
                  <dt className="text-xs text-ink/65">{f.label}</dt>
                  <dd className="num break-words text-[13px] font-semibold text-ink">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {record.directors && record.directors.length > 0 && (
            <div>
              <p className="mb-1.5 text-[13px] font-semibold text-ink">
                Directors and officers ({record.directors.length})
              </p>
              <ul className="divide-y divide-line rounded-control border border-line bg-card">
                {record.directors.map((d, i) => (
                  <li key={`${d.name}-${i}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{d.name}</p>
                      {d.address && <p className="truncate text-xs text-ink/65">{d.address}</p>}
                    </div>
                    <span className="shrink-0 rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-medium text-info">
                      {d.role}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
