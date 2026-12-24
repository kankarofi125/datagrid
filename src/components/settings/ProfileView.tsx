"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { getUserInitials } from "@/components/layout/app-nav";
import { step } from "@/components/layout/motion";
import { PageShell } from "@/components/motion/PageChrome";
import { Button } from "@/components/ui/Button";
import { Glyph } from "@/components/ui/Glyph";
import { Sheet } from "@/components/ui/Sheet";
import { CloseAccount } from "@/components/settings/CloseAccount";
import { CopyButton, NavRow, Pill, SettingLine } from "@/components/settings/SettingsUI";
import { tierLabel, tierNote, type ProfileSummary } from "@/components/settings/profile";

type SheetKey = "personal" | "pin" | "banking" | "account" | "close";

/**
 * Profile and security, one layout for phone and computer: who the customer is, then
 * settings as rows. Anything with a form opens in a sheet, so each form is mounted once.
 */
export function ProfileView({
  profile,
  completion,
  memberSince,
  personalPanel,
  pinPanel,
  twofaPanel,
  bankingPanel,
  preferences,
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
  preferences: ReactNode;
  accountPanel: ReactNode;
  showGoogle: boolean;
}) {
  const [activeSheet, setActiveSheet] = useState<SheetKey | null>(null);
  const displayName = profile.name?.trim() || "DataGrid member";
  const phone = formatPhoneDisplay(profile.phoneLocal) || profile.phoneLocal;
  const va = profile.virtualAccount;
  const bankLinked = Boolean(va) || profile.kycStatus === "APPROVED";
  // Five things make up a finished account: each is one square.
  const done = Math.round(completion / 20);

  const sheets: Record<SheetKey, { title: string; content: ReactNode }> = {
    personal: { title: "Personal details", content: personalPanel },
    pin: { title: "Security", content: pinPanel },
    banking: { title: "Bank account and NIN", content: bankingPanel },
    account: { title: "Account record", content: accountPanel },
    close: { title: "Close account", content: <CloseAccount /> },
  };
  const selected = activeSheet ? sheets[activeSheet] : null;

  return (
    <PageShell>
      <h1 className="sr-only">Profile and security</h1>
      <div className="bento lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-gutter lg:col-span-5 xl:col-span-4">
          <section aria-label="Profile overview" className="forest-card grid-mark rise p-5 lg:p-7">
            <div className="flex items-start justify-between gap-3">
              <span
                aria-hidden
                className="display grid h-16 w-16 place-items-center rounded-[18px] bg-well text-[22px] text-ink"
              >
                {getUserInitials(profile.name ?? undefined, profile.phoneLocal)}
              </span>
              <Button variant="inverse-ghost" onClick={() => setActiveSheet("personal")}>
                Edit profile
              </Button>
            </div>
            <h2
              className={cn(
                "display mt-6 break-words text-ink",
                // A long name steps down, so that no word is cut in two.
                displayName.split(/\s+/).some((word) => word.length > 14)
                  ? "text-[22px]"
                  : displayName.length > 22
                    ? "text-[26px]"
                    : "text-[34px] lg:text-[40px]"
              )}
            >
              {displayName}
            </h2>
            <p className="num mt-2 text-[15px] text-ink/80">{phone}</p>
            {profile.email && <p className="break-all text-[13px] text-ink/65">{profile.email}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Pill tone="info">{tierLabel(profile.kycTier)}</Pill>
              <Pill tone={profile.isActive ? "success" : "warning"}>
                {profile.isActive ? "Active" : "Restricted"}
              </Pill>
            </div>
            <div className="mt-6 flex items-center justify-between gap-3">
              <div>
                <p className="num text-[13px] font-bold text-ink">Account setup {completion}%</p>
                <p className="num text-xs text-ink/65">Member since {memberSince}</p>
              </div>
              <span aria-hidden className="flex gap-1">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className={cn("h-4 w-4 rounded-[5px]", i < done ? "bg-success-bright" : "bg-well-2")}
                  />
                ))}
              </span>
            </div>
          </section>

          <nav aria-label="Your activity" className="surface rise grid grid-cols-2 p-2" style={step(1)}>
            {[
              ["/history", "Orders", String(profile._count.transactions)],
              ["/analytics", "Lifetime", formatNaira(profile.lifetimeVolume, { compact: true })],
              ["/schedules", "Auto-pay", String(profile._count.schedules)],
              ["/referrals", "Referrals", String(profile._count.referrals)],
            ].map(([href, label, value]) => (
              <Link key={href} href={href} className="pressable min-w-0 rounded-control px-3 py-2.5 hover:bg-well">
                <span className="display num block truncate text-[22px] text-ink">{value}</span>
                <span className="mt-0.5 block text-xs text-ink/65">{label}</span>
              </Link>
            ))}
          </nav>

          <section aria-label="Account number" className="surface rise p-5" style={step(2)}>
            {va ? (
              <>
                <p className="text-[13px] font-semibold text-ink/65">{va.bankName || "PalmPay"}</p>
                <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0">
                    <p className="display num text-[30px] text-ink">{va.accountNumber}</p>
                    <p className="mt-1 break-words text-[13px] text-ink/72">{va.accountName}</p>
                  </div>
                  <CopyButton value={va.accountNumber} label="Copy account number" />
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">No account number yet</h2>
                    <p className="mt-1 text-[13px] leading-snug text-ink/65">{tierNote(profile)}</p>
                  </div>
                  <Glyph name="bank" size={32} />
                </div>
                <Button fullWidth className="mt-4" onClick={() => setActiveSheet("banking")}>
                  Set up bank account
                </Button>
              </>
            )}
          </section>
        </div>

        <div className="bento min-w-0 items-start lg:col-span-7 xl:col-span-8 xl:grid-cols-2">
          <div className="min-w-0 space-y-gutter">
            <Tile title="Security" order={1}>
              <NavRow
                label="Transaction PIN"
                trailing={profile.pinHash ? "Set" : <span className="text-warning">Not set</span>}
                onClick={() => setActiveSheet("pin")}
              />
              <div className="border-t border-line px-5 py-3.5">{twofaPanel}</div>
              {showGoogle && (
                <div className="border-t border-line px-5 py-3.5">
                  <SettingLine
                    title="Google sign-in"
                    description={
                      profile.googleLinked
                        ? undefined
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
            </Tile>

            <Tile title="Account" order={2}>
              <NavRow label="Personal details" onClick={() => setActiveSheet("personal")} />
              <NavRow
                label="Bank account and NIN"
                trailing={bankLinked ? "Linked" : <span className="text-warning">Set up</span>}
                onClick={() => setActiveSheet("banking")}
              />
              <NavRow
                label="Account record"
                trailing={<span className="num">{profile.referralCode}</span>}
                onClick={() => setActiveSheet("account")}
              />
              <NavRow label="Close account" onClick={() => setActiveSheet("close")} />
            </Tile>
          </div>

          <div className="min-w-0 space-y-gutter">
            <Tile title="Appearance and comfort" order={3}>
              <div className="divide-y divide-line border-t border-line px-5 [&>*]:py-3.5">{preferences}</div>
            </Tile>

            <Tile title="Help and legal" order={4}>
              <NavRow label="Help and support" href="/help" />
              <NavRow label="Terms of use" href="/terms" away />
              <NavRow label="Privacy policy" href="/privacy" away />
            </Tile>

            <LogoutButton />
          </div>
        </div>
      </div>

      <Sheet open={Boolean(selected)} onClose={() => setActiveSheet(null)} title={selected?.title}>
        {selected?.content}
      </Sheet>
    </PageShell>
  );
}

function Tile({ title, order, children }: { title: string; order: number; children: ReactNode }) {
  return (
    <section aria-label={title} className="surface rise overflow-hidden" style={step(order)}>
      <h2 className="px-5 pb-2 pt-5 text-[17px] font-bold tracking-[-0.02em] text-ink">{title}</h2>
      {children}
    </section>
  );
}
