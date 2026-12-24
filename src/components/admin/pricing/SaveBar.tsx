"use client";

import type { Change } from "@/components/admin/pricing/drafts";
import { count } from "@/components/admin/pricing/words";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { SERVICE_NAMES, SERVICES, type ServiceCode } from "@/lib/pricing/rules";

/** Unsaved prices: above the tab bar on phones, at the foot of the content from `lg`. */
export function SaveBar({
  changes,
  service,
  saving,
  onSave,
  onDiscard,
  onFix,
}: {
  changes: Change[];
  /** The tab on screen. */
  service: ServiceCode;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onFix: (change: Change) => void;
}) {
  const broken = changes.filter((c) => c.issue?.level === "stop");
  const others = changes.some((c) => c.item.service !== service);
  const where = SERVICES.filter((s) => changes.some((c) => c.item.service === s)).map(
    (s) => SERVICE_NAMES[s]
  );
  const list =
    where.length > 1 ? `${where.slice(0, -1).join(", ")} and ${where.at(-1)}` : where[0];

  return (
    // Like MobileActionBar: it drops down when the keyboard hides the tab bar, and
    // preventDefault keeps the field focused so a tap on Save is not lost.
    <div
      role="region"
      aria-label="Unsaved changes"
      onMouseDown={(event) => event.preventDefault()}
      className="on-forest fixed inset-x-2 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom,0px))] z-30 rounded-card bg-forest px-4 py-3 shadow-lift ring-1 ring-(--float-line) lg:sticky lg:inset-x-auto lg:bottom-gutter lg:mt-gutter lg:px-5 pointer-coarse:max-lg:[body:has(input:focus)_&]:bottom-2"
    >
      <div className="mx-auto flex max-w-xl flex-wrap items-center gap-x-4 gap-y-2 lg:max-w-none">
        <div role="status" className="min-w-0 flex-1 basis-full sm:basis-0">
          <p className="num text-[17px] font-bold text-ink">
            {count(changes.length, ["price", "prices"])} changed
            {others ? <span className="font-medium text-ink/65"> in {list}</span> : null}
          </p>
          {broken.length > 0 ? (
            <button
              type="button"
              onClick={() => onFix(broken[0]!)}
              className="-my-1.5 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-danger underline underline-offset-2 lg:min-h-8"
            >
              <Icon name="alert" size={15} />
              {broken.length === 1 ? "1 price needs fixing" : `${broken.length} prices need fixing`}
            </button>
          ) : null}
        </div>
        <Button variant="inverse-ghost" className="max-sm:flex-1" disabled={saving} onClick={onDiscard}>
          Discard
        </Button>
        <Button
          className="max-sm:flex-[2] sm:min-w-52"
          size="lg"
          loading={saving}
          disabled={broken.length > 0}
          onClick={onSave}
        >
          Save {count(changes.length, ["change", "changes"])}
        </Button>
      </div>
    </div>
  );
}
