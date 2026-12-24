"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import {
  NavRow,
  Pill,
  SettingLine,
} from "@/components/settings/SettingsUI";
import {
  initialsOf,
  tierLabel,
  tierNote,
  type ProfileSummary,
} from "@/components/settings/profile";
import { step } from "@/components/layout/motion";

const SECTIONS: { id: string; label: string; icon: IconName }[] = [
  { id: "personal", label: "Personal details", icon: "user" },
  { id: "security", label: "Security", icon: "shield" },
  { id: "bank", label: "Bank account and NIN", icon: "bank" },
  { id: "preferences", label: "Preferences", icon: "settings" },
  { id: "record", label: "Account record", icon: "id-card" },
  { id: "support", label: "Support and legal", icon: "help" },
];

export function DesktopProfileView({
  profile,
  completion,
  memberSince,
  personalPanel,
  pinPanel,
  twofaPanel,
  bankingPanel,
  preferencesPanel,
  accountPanel,
  showGoogle,
}: {
  profile: ProfileSummary;
  completion: number;
  memberSince: string;
  personalPanel: ReactNode;
  pinPanel: ReactNode;
  twofaPanel: ReactNode;
  bankingPanel: ReactNode;
  preferencesPanel: ReactNode;
  accountPanel: ReactNode;
  showGoogle: boolean;
}) {
  const [active, setActive] = useState("personal");
  const [bankOpen, setBankOpen] = useState(false);
  const displayName = profile.name?.trim() || "DataGrid member";
  const phone = formatPhoneDisplay(profile.phoneLocal) || profile.phoneLocal;

  // A click wins until the reader scrolls again: the last sections are too
  // short to reach the top of the window.
  const clickedRef = useRef(false);

  useEffect(() => {
    const spy = () => {
      if (clickedRef.current) return;
      const root = document.documentElement;
      const remaining = root.scrollHeight - window.scrollY - window.innerHeight;
      // Near the end the reading line moves down so every section can become current.
      const line = 140 + Math.max(0, window.innerHeight - 140 - remaining) * (window.scrollY > 0 ? 1 : 0);
      let current = SECTIONS[0]!.id;
      for (const section of SECTIONS) {
        const el = document.getElementById(`settings-${section.id}`);
        if (el?.offsetParent && el.getBoundingClientRect().top <= line) current = section.id;
      }
      setActive(current);
    };
    const release = () => {
      clickedRef.current = false;
    };
    const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    events.forEach((name) => window.addEventListener(name, release, { passive: true }));
    window.addEventListener("scroll", spy, { passive: true });
    return () => {
      events.forEach((name) => window.removeEventListener(name, release));
      window.removeEventListener("scroll", spy);
    };
  }, []);

  function jump(id: string) {
    clickedRef.current = true;
    setActive(id);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById(`settings-${id}`)
      ?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[300px_minmax(0,1fr)] gap-5 px-7 py-6 xl:grid-cols-[320px_minmax(0,1fr)] xl:px-9">
      <aside className="space-y-5">
        <section aria-label="Profile overview" className="surface rise p-6">
          <span
            aria-hidden
            className="num grid h-16 w-16 place-items-center rounded-full bg-forest text-xl font-bold text-white"
          >
            {initialsOf(profile.name)}
          </span>
          <h2 className="mt-4 break-words text-xl font-semibold leading-snug tracking-[-0.015em] text-ink">
            {displayName}
          </h2>
          <p className="num mt-1 text-sm text-ink/65">{phone}</p>
          {profile.email && <p className="break-all text-[13px] text-ink/65">{profile.email}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Pill tone="info">{tierLabel(profile.kycTier)}</Pill>
            <Pill tone={profile.isActive ? "success" : "warning"}>
              {profile.isActive ? "Active" : "Restricted"}
            </Pill>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink/65">{tierNote(profile)}</p>
          <div className="mt-4 flex items-baseline justify-between text-xs">
            <span className="font-medium text-ink">Account setup</span>
            <span className="num text-ink/65">{completion}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-well">
            <div className="grow-x h-full rounded-full bg-success" style={{ width: `${completion}%` }} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2 border-t border-line pt-4">
            {[
              ["/history", "Orders", String(profile._count.transactions)],
              ["/analytics", "Lifetime", formatNaira(profile.lifetimeVolume, { compact: true })],
              ["/schedules", "Auto-pay", String(profile._count.schedules)],
              ["/referrals", "Referrals", String(profile._count.referrals)],
            ].map(([href, label, value]) => (
              <Link key={href} href={href} className="pressable rounded-control bg-well px-3 py-2 hover:bg-info-soft">
                <span className="num block truncate text-lg font-bold text-ink">{value}</span>
                <span className="block text-xs text-ink/65">{label}</span>
              </Link>
            ))}
          </div>
          <p className="mt-3 text-xs text-ink/60">Member since {memberSince}</p>
        </section>

        <nav aria-label="Settings sections" className="surface sticky top-20 p-2">
          {SECTIONS.map((section, index) => (
            <button
              key={section.id}
              type="button"
              aria-current={active === section.id ? "true" : undefined}
              onClick={() => jump(section.id)}
              // The sticky card stays still; a moving parent would disturb it.
              style={step(1 + index)}
              data-reveal
              className={cn(
                "rise flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left text-sm transition-colors",
                active === section.id
                  ? "bg-brand-soft font-semibold text-brand-hover"
                  : "font-medium text-ink hover:bg-well"
              )}
            >
              <Icon name={section.icon} size={18} className={active === section.id ? "text-brand" : "text-ink/60"} />
              {section.label}
            </button>
          ))}
        </nav>
      </aside>

      <div className="rise-group min-w-0 space-y-5">
        <Panel id="personal" title="Personal details" description="Your name and the email we send receipts and sign-in codes to.">
          {personalPanel}
        </Panel>

        <Panel id="security" title="Security" description="What protects your money and your sign-in.">
          <div className="divide-y divide-line [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
            <div>{pinPanel}</div>
            <div>{twofaPanel}</div>
            {showGoogle && (
              <div>
                <SettingLine
                  icon="user"
                  title="Google sign-in"
                  description={
                    profile.googleLinked
                      ? "You can sign in with your Google account."
                      : "Sign in with Google using your account email to link it."
                  }
                  trailing={
                    <Pill tone={profile.googleLinked ? "success" : "info"}>
                      {profile.googleLinked ? "Linked" : "Not linked"}
                    </Pill>
                  }
                />
              </div>
            )}
          </div>
        </Panel>

        <Panel id="bank" title="Bank account and NIN" description="Your own account number for adding money by transfer.">
          {profile.virtualAccount ? (
            bankingPanel
          ) : (
            <SettingLine
              icon="bank"
              title="No account number yet"
              description="Add your NIN or BVN once to get a permanent account in your name."
              trailing={
                <Button variant="secondary" onClick={() => setBankOpen(true)}>
                  Set up
                </Button>
              }
            />
          )}
        </Panel>

        <Panel id="preferences" title="Preferences" description="Saved on this device only.">
          <div className="divide-y divide-line [&>*]:py-3.5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
            {preferencesPanel}
          </div>
        </Panel>

        <Panel id="record" title="Account record" description="Your verification status, sign-ins and referral code.">
          {accountPanel}
        </Panel>

        <Panel id="support" title="Support and legal">
          <div className="-mx-3.5 [&>*+*]:border-t [&>*+*]:border-line">
            <NavRow icon="help" label="Help and support" href="/help" />
            <NavRow icon="receipt" label="Terms of use" href="/terms" />
            <NavRow icon="shield" label="Privacy policy" href="/privacy" />
          </div>
        </Panel>

        <div className="max-w-xs">
          <LogoutButton />
        </div>
      </div>

      <Sheet open={bankOpen} onClose={() => setBankOpen(false)} title="Bank account and NIN">
        {bankingPanel}
      </Sheet>
    </div>
  );
}

function Panel({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={`settings-${id}`}
      aria-labelledby={`settings-${id}-title`}
      className="surface scroll-mt-24 p-6"
      data-reveal
    >
      <h2 id={`settings-${id}-title`} className="text-base font-semibold tracking-[-0.015em] text-ink">
        {title}
      </h2>
      {description && <p className="mt-0.5 text-[13px] text-ink/65">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
