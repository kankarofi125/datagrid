"use client";

import { useState, type ReactNode } from "react";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import Link from "next/link";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import {
  CopyButton,
  NavRow,
  Pill,
} from "@/components/settings/SettingsUI";
import {
  initialsOf,
  tierLabel,
  tierNote,
  type ProfileSummary,
} from "@/components/settings/profile";

type SheetKey = "personal" | "pin" | "twofa" | "banking" | "account";

export function MobileProfileView({
  profile,
  completion,
  personalSheet,
  pinSheet,
  twofaSheet,
  bankingSheet,
  preferences,
  accountSheet,
  showGoogle,
}: {
  profile: ProfileSummary;
  completion: number;
  personalSheet: ReactNode;
  pinSheet: ReactNode;
  twofaSheet: ReactNode;
  bankingSheet: ReactNode;
  preferences: ReactNode;
  accountSheet: ReactNode;
  showGoogle: boolean;
}) {
  const [activeSheet, setActiveSheet] = useState<SheetKey | null>(null);
  const displayName = profile.name?.trim() || "DataGrid member";
  const phone = formatPhoneDisplay(profile.phoneLocal) || profile.phoneLocal;
  const va = profile.virtualAccount;
  const bankLinked = Boolean(va) || profile.kycStatus === "APPROVED";

  const sheets: Record<SheetKey, { title: string; content: ReactNode }> = {
    personal: { title: "Personal details", content: personalSheet },
    pin: { title: "Transaction PIN", content: pinSheet },
    twofa: { title: "Email two-factor", content: twofaSheet },
    banking: { title: "Bank account and NIN", content: bankingSheet },
    account: { title: "Account record", content: accountSheet },
  };
  const selected = activeSheet ? sheets[activeSheet] : null;

  return (
    <div className="rise-group mx-auto max-w-lg space-y-5 px-4 pb-8 pt-5">
      <section aria-label="Profile overview" className="flex flex-col items-center text-center">
        <span
          aria-hidden
          className="num grid h-20 w-20 place-items-center rounded-full bg-forest text-2xl font-bold text-white shadow-card"
        >
          {initialsOf(profile.name)}
        </span>
        <h2 className="mt-3 max-w-full break-words text-xl font-semibold tracking-[-0.015em] text-ink">
          {displayName}
        </h2>
        <p className="num mt-0.5 text-sm text-ink/65">{phone}</p>
        {profile.email && (
          <p className="max-w-full break-all text-[13px] text-ink/65">{profile.email}</p>
        )}
        <div className="mt-2.5 flex flex-wrap justify-center gap-2">
          <Pill tone="info">{tierLabel(profile.kycTier)}</Pill>
          <Pill tone={profile.isActive ? "success" : "warning"}>
            {profile.isActive ? "Active" : "Restricted"}
          </Pill>
        </div>
        <Button variant="ghost" size="md" className="mt-3" onClick={() => setActiveSheet("personal")}>
          Edit profile
        </Button>
      </section>

      <section aria-label="Verification" className="surface p-4" data-reveal>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-semibold text-ink">{tierLabel(profile.kycTier)} account</p>
          <p className="num text-xs text-ink/65">Setup {completion}%</p>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-well">
          <div className="h-full origin-left" data-reveal="line-x">
            <div className="grow-x h-full rounded-full bg-success" style={{ width: `${completion}%` }} />
          </div>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-ink/65">{tierNote(profile)}</p>
        {va ? (
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
            <div className="min-w-0">
              <p className="text-xs text-ink/65">{va.bankName || "PalmPay"}</p>
              <p className="num text-xl font-bold tracking-[0.03em] text-ink">{va.accountNumber}</p>
              <p className="break-words text-xs text-ink/65">{va.accountName}</p>
            </div>
            <CopyButton value={va.accountNumber} label="Copy account number" />
          </div>
        ) : (
          <Button fullWidth variant="secondary" className="mt-3" onClick={() => setActiveSheet("banking")}>
            Set up bank account
          </Button>
        )}
      </section>

      <nav aria-label="Your activity" className="surface grid grid-cols-4 overflow-hidden" data-reveal>
        {[
          ["/history", "Orders", String(profile._count.transactions)],
          ["/analytics", "Lifetime", formatNaira(profile.lifetimeVolume, { compact: true })],
          ["/schedules", "Auto-pay", String(profile._count.schedules)],
          ["/referrals", "Referrals", String(profile._count.referrals)],
        ].map(([href, label, value]) => (
          <Link key={href} href={href} className="pressable min-w-0 px-1 py-3 text-center active:bg-well">
            <span className="num block truncate text-base font-bold text-ink">{value}</span>
            <span className="block text-[11px] text-ink/65">{label}</span>
          </Link>
        ))}
      </nav>

      <Group title="Account">
        <NavRow icon="user" label="Personal details" onClick={() => setActiveSheet("personal")} />
        <NavRow
          icon="bank"
          label="Bank account and NIN"
          trailing={bankLinked ? "Linked" : <span className="text-warning">Set up</span>}
          onClick={() => setActiveSheet("banking")}
        />
        <NavRow
          icon="id-card"
          label="Account record"
          trailing={<span className="num">{profile.referralCode}</span>}
          onClick={() => setActiveSheet("account")}
        />
      </Group>

      <Group title="Security">
        <NavRow
          icon="lock"
          label="Transaction PIN"
          trailing={profile.pinHash ? "Protected" : <span className="text-warning">Not set</span>}
          onClick={() => setActiveSheet("pin")}
        />
        <NavRow
          icon="mail"
          label="Email two-factor"
          trailing={profile.totpEnabled ? <span className="text-success">On</span> : "Off"}
          onClick={() => setActiveSheet("twofa")}
        />
        {showGoogle && (
          <div className="list-row px-3.5">
            <span className="icon-tile shrink-0">
              <Icon name="user" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">Google sign-in</p>
              {!profile.googleLinked && (
                <p className="text-xs leading-relaxed text-ink/65">
                  Sign in with Google using your account email to link it.
                </p>
              )}
            </div>
            <span className="shrink-0 text-xs font-medium text-ink/60">
              {profile.googleLinked ? "Linked" : "Not linked"}
            </span>
          </div>
        )}
      </Group>

      <section aria-label="Preferences" data-reveal>
        <p className="mb-2 px-1 text-[13px] font-semibold text-ink/65">Preferences</p>
        <div className="surface divide-y divide-line px-3.5 [&>*]:py-3">{preferences}</div>
      </section>

      <Group title="Support and legal">
        <NavRow icon="help" label="Help and support" href="/help" />
        <NavRow icon="receipt" label="Terms of use" href="/terms" />
        <NavRow icon="shield" label="Privacy policy" href="/privacy" />
      </Group>

      <LogoutButton />

      <Sheet open={Boolean(selected)} onClose={() => setActiveSheet(null)} title={selected?.title}>
        {selected?.content}
      </Sheet>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} data-reveal>
      <p className="mb-2 px-1 text-[13px] font-semibold text-ink/65">{title}</p>
      <div className="surface overflow-hidden [&>*+*]:border-t [&>*+*]:border-line">{children}</div>
    </section>
  );
}
