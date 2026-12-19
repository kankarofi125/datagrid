"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { performClientLogout } from "@/lib/auth/client-logout";
import { cn } from "@/lib/cn";
import { resolveAuthDestination } from "@/lib/domains";
import { triggerHaptic } from "@/lib/haptics";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import type { DedicatedAccountInfo } from "@/components/settings/DedicatedAccountCard";

type SheetKey =
  | "personal"
  | "pin"
  | "twofa"
  | "banking"
  | "preferences"
  | "account";

type SheetMeta = {
  key: SheetKey;
  eyebrow: string;
  title: string;
  content: ReactNode;
};

function formatAccountDigits(num: string): string {
  const digits = num.replace(/\D/g, "");
  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return num;
}

function tierBadgeShort(tier: string): string {
  if (!tier || tier === "T0") return "Standard";
  if (tier === "T1") return "Tier 1";
  if (tier === "T2") return "Tier 2";
  if (tier === "T3") return "Tier 3";
  return tier;
}

export function MobileProfileView({
  profile,
  completion,
  personalSheet,
  pinSheet,
  twofaSheet,
  bankingSheet,
  preferencesSheet,
  accountSheet,
}: {
  profile: {
    name: string | null;
    email: string | null;
    phoneLocal: string;
    referralCode: string;
    kycTier: string;
    kycStatus: string;
    role: string;
    lifetimeVolume: number;
    pinHash: boolean;
    totpEnabled: boolean;
    isActive: boolean;
    virtualAccount: DedicatedAccountInfo | null;
    _count: {
      transactions: number;
      beneficiaries: number;
      schedules: number;
      referrals: number;
      tickets: number;
    };
  };
  completion: number;
  personalSheet: ReactNode;
  pinSheet: ReactNode;
  twofaSheet: ReactNode;
  bankingSheet: ReactNode;
  preferencesSheet: ReactNode;
  accountSheet: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const sheetTitleId = useId();

  const [activeSheet, setActiveSheet] = useState<SheetKey | null>(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const displayName = profile.name?.trim() || "DataGrid Member";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase() || "DG";
  const formattedPhone = formatPhoneDisplay(profile.phoneLocal) || profile.phoneLocal;
  const ninLinked =
    Boolean(profile.virtualAccount) || profile.kycStatus === "APPROVED";

  const sheets: Record<SheetKey, SheetMeta> = {
    personal: {
      key: "personal",
      eyebrow: "Identity",
      title: "Personal Details",
      content: personalSheet,
    },
    pin: {
      key: "pin",
      eyebrow: "Purchase Security",
      title: "Transaction PIN",
      content: pinSheet,
    },
    twofa: {
      key: "twofa",
      eyebrow: "Sign-In Protection",
      title: "Email Two-Factor (2FA)",
      content: twofaSheet,
    },
    banking: {
      key: "banking",
      eyebrow: "Dedicated NUBAN",
      title: "Bank Account & NIN",
      content: bankingSheet,
    },
    preferences: {
      key: "preferences",
      eyebrow: "Experience",
      title: "Haptics & Low Data",
      content: preferencesSheet,
    },
    account: {
      key: "account",
      eyebrow: "Account Record",
      title: "Account & Referral",
      content: accountSheet,
    },
  };

  const selected = activeSheet ? sheets[activeSheet] : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activeSheet) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          /* ignore */
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [activeSheet]);

  // Safari fallback for `closedby="any"` light dismiss
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === "undefined") return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const outside = (e: PointerEvent) => {
      const r = (surfaceRef.current || dialog).getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e) && dialog.open) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  async function copyAccountNumber() {
    const acct = profile.virtualAccount?.accountNumber;
    if (!acct) return;
    try {
      await navigator.clipboard.writeText(acct);
      triggerHaptic("success");
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 1800);
    } catch {
      /* ignore */
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    triggerHaptic("navigation");
    await performClientLogout(
      "/api/auth/logout",
      resolveAuthDestination("/login")
    );
  }

  const closedByProps = { closedby: "any" } as Record<string, string>;

  return (
    <div className="pb-8">
      {/* ── CONCEPT C TOP: Deep Curved Radiant Forest-Emerald Aurora Canopy ── */}
      <section
        aria-label="Profile overview"
        className="relative overflow-hidden rounded-b-[34px] px-4 pb-12 text-white shadow-[0_22px_50px_-28px_rgba(4,28,19,0.85)] sm:px-5"
        style={{
          paddingTop: "max(14px, env(safe-area-inset-top, 14px))",
          background:
            "radial-gradient(circle at 84% 12%, rgba(28, 178, 110, 0.34), transparent 48%), radial-gradient(circle at 12% 76%, rgba(16, 134, 83, 0.22), transparent 52%), linear-gradient(168deg, #073323 0%, #05251a 58%, #031911 100%)",
        }}
      >
        {/* Subtle decorative concentric aurora rings */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full border border-white/[0.06]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-6 -top-6 h-36 w-36 rounded-full border border-white/[0.05]"
        />

        {/* Canopy Header Row: Frosted Back Button | Centered "Profile" | Status Pill */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <BackButton
            variant="floating"
            condensed
            fallbackHref="/dashboard"
            label="Profile"
            ariaLabel="Go back to previous page"
            className="border border-white/16 bg-white/[0.1] text-white shadow-none backdrop-blur-md hover:bg-white/[0.16] hover:text-white [&_span]:bg-transparent [&_span]:text-white"
          />

          <h1 className="text-[16px] font-bold tracking-[-0.02em] text-white">
            Profile
          </h1>

          <span
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold backdrop-blur-md",
              profile.isActive
                ? "border-emerald-300/25 bg-white/[0.09] text-white"
                : "border-amber-300/35 bg-amber-400/15 text-amber-100"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                profile.isActive ? "bg-[#4ade80]" : "bg-amber-400"
              )}
            />
            {profile.isActive ? "Active" : "Restricted"}
          </span>
        </div>

        {/* Identity Row: Sculpted Gold-Emerald Avatar + Name/Phone + Edit Button */}
        <div className="relative z-10 mt-5 flex items-center gap-3.5">
          <span className="font-mono-num grid h-[54px] w-[54px] shrink-0 place-items-center rounded-full border-2 border-[#4ade80]/55 bg-gradient-to-br from-[#eab85c] via-[#d89d3a] to-[#b87b1e] text-[17px] font-bold text-white shadow-[0_0_24px_-4px_rgba(74,222,128,0.55)]">
            {initials}
          </span>

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[19px] font-bold leading-tight tracking-[-0.02em] text-white">
              {displayName}
            </h2>
            <p className="font-mono-num mt-1 truncate text-[12px] text-white/68">
              {formattedPhone} · {tierBadgeShort(profile.kycTier)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveSheet("personal")}
            aria-label="Edit personal details"
            className="pressable grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/16 bg-white/[0.1] text-white/90 backdrop-blur-md transition hover:bg-white/[0.18]"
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
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </button>
        </div>

        {/* Frosted Dark-Glass Security Health Strip (tappable status chips + strength meter) */}
        <div className="relative z-10 mt-4 flex items-center justify-between gap-2.5 rounded-[16px] border border-white/12 bg-white/[0.07] px-3 py-2.5 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveSheet("pin")}
              className={cn(
                "pressable font-mono-num inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition",
                profile.pinHash
                  ? "border-emerald-300/25 bg-emerald-400/12 text-[#bbf7d0]"
                  : "border-amber-300/30 bg-amber-400/15 text-amber-200"
              )}
            >
              <span>PIN</span>
              <span>{profile.pinHash ? "✓" : "!"}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSheet("twofa")}
              className={cn(
                "pressable font-mono-num inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition",
                profile.totpEnabled
                  ? "border-emerald-300/25 bg-emerald-400/12 text-[#bbf7d0]"
                  : "border-white/16 bg-white/[0.06] text-white/70"
              )}
            >
              <span>2FA</span>
              <span>{profile.totpEnabled ? "✓" : "Off"}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSheet("banking")}
              className={cn(
                "pressable font-mono-num inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition",
                ninLinked
                  ? "border-emerald-300/25 bg-emerald-400/12 text-[#bbf7d0]"
                  : "border-amber-300/30 bg-amber-400/15 text-amber-200"
              )}
            >
              <span>NIN</span>
              <span>{ninLinked ? "✓" : "!"}</span>
            </button>
          </div>

          <div className="w-[88px] shrink-0 text-right">
            <p className="font-mono-num text-[10.5px] font-bold text-[#86efac]">
              {completion}% {completion >= 80 ? "Strong" : "Setup"}
            </p>
            <div className="mt-1 h-[4px] overflow-hidden rounded-full bg-white/16">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#22c55e] to-[#86efac] transition-[width] duration-500"
                style={{ width: `${Math.max(12, completion)}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── CONCEPT C OVERLAP: Elevated Dedicated Funding Account & Live Summary Card ── */}
      <div className="relative z-10 -mt-7 space-y-5 px-4 sm:px-5">
        <section
          aria-label="Dedicated funding account"
          className="rounded-[22px] border border-ink/[0.08] bg-white p-4 shadow-[0_18px_40px_-22px_rgba(4,28,19,0.28)]"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-bold tracking-[-0.015em] text-ink">
              Dedicated Funding Account
            </p>
            <span className="font-mono-num inline-flex items-center gap-1 rounded-full bg-green/[0.09] px-2.5 py-0.5 text-[10px] font-bold text-green">
              {profile.virtualAccount?.bankName || "PalmPay"}
            </span>
          </div>

          {profile.virtualAccount ? (
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono-num text-[22px] font-bold leading-none tracking-[0.04em] text-ink">
                  {formatAccountDigits(profile.virtualAccount.accountNumber)}
                </p>
                <p className="mt-1 truncate text-[11px] text-ink/52">
                  {profile.virtualAccount.accountName}
                </p>
              </div>
              <button
                type="button"
                onClick={copyAccountNumber}
                className="pressable inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0e5a3b] to-[#168653] px-3.5 text-xs font-bold text-white shadow-[0_8px_18px_-10px_rgba(14,90,59,0.85)] transition hover:brightness-110"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  {copiedAccount ? (
                    <path d="m5 13 4 4L19 7" />
                  ) : (
                    <>
                      <rect x="9" y="9" width="13" height="13" rx="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </>
                  )}
                </svg>
                <span>{copiedAccount ? "Copied" : "Copy"}</span>
              </button>
            </div>
          ) : (
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink/82">
                  Activate your permanent NUBAN
                </p>
                <p className="mt-0.5 text-[11px] text-ink/50">
                  Link NIN or BVN to generate your dedicated account
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet("banking")}
                className="pressable inline-flex h-9 shrink-0 items-center rounded-full bg-[#083826] px-3.5 text-xs font-bold text-white shadow-sm"
              >
                Set up
              </button>
            </div>
          )}

          {/* Live Compact Activity Summary Strip (Orders · Lifetime · Referrals) */}
          <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-ink/[0.07] pt-3 text-[11.5px]">
            <Link
              href="/history"
              className="truncate text-ink/60 transition hover:text-green"
            >
              <span className="font-mono-num font-bold text-ink">
                {profile._count.transactions}
              </span>{" "}
              Orders
            </Link>
            <span className="text-ink/20" aria-hidden>
              ·
            </span>
            <Link
              href="/analytics"
              className="truncate text-ink/60 transition hover:text-green"
            >
              <span className="font-mono-num font-bold text-ink">
                {formatNaira(profile.lifetimeVolume, { compact: true })}
              </span>{" "}
              Lifetime
            </Link>
            <span className="text-ink/20" aria-hidden>
              ·
            </span>
            <Link
              href="/referrals"
              className="truncate text-ink/60 transition hover:text-green"
            >
              <span className="font-mono-num font-bold text-ink">
                {profile._count.referrals}
              </span>{" "}
              Referrals
            </Link>
          </div>
        </section>

        {/* ── CONCEPT B DETAILS: "ACCOUNT & SECURITY" Grouped Card ── */}
        <section aria-labelledby="profile-group-account">
          <p
            id="profile-group-account"
            className="font-mono-num mb-2 px-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink/48"
          >
            Account &amp; Security
          </p>
          <div className="divide-y divide-ink/[0.06] overflow-hidden rounded-[22px] border border-ink/[0.08] bg-white shadow-[0_8px_24px_-18px_rgba(6,28,20,0.2)]">
            <SettingsRowButton
              icon={<UserOutlineIcon />}
              label="Personal Details"
              onClick={() => setActiveSheet("personal")}
            />
            <SettingsRowButton
              icon={<LockOutlineIcon />}
              label="Transaction PIN"
              trailing={
                <span
                  className={cn(
                    "text-xs font-medium",
                    profile.pinHash ? "text-ink/52" : "font-semibold text-amber-700"
                  )}
                >
                  {profile.pinHash ? "Protected" : "Not set"}
                </span>
              }
              onClick={() => setActiveSheet("pin")}
            />
            <SettingsRowButton
              icon={<MailOutlineIcon />}
              label="Email 2FA"
              trailing={
                <span
                  className={cn(
                    "text-xs font-medium",
                    profile.totpEnabled ? "text-green" : "text-ink/48"
                  )}
                >
                  {profile.totpEnabled ? "Enabled" : "Off"}
                </span>
              }
              onClick={() => setActiveSheet("twofa")}
            />
            <SettingsRowButton
              icon={<BankOutlineIcon />}
              label="Bank Account & NIN"
              trailing={
                <span
                  className={cn(
                    "text-xs font-medium",
                    ninLinked ? "text-green" : "text-amber-700"
                  )}
                >
                  {ninLinked ? "Linked" : "Set up"}
                </span>
              }
              onClick={() => setActiveSheet("banking")}
            />
            <SettingsRowButton
              icon={<IdTagOutlineIcon />}
              label="Account & Referral"
              trailing={
                <span className="font-mono-num rounded-full bg-[#f5f4ef] px-2 py-0.5 text-[10.5px] font-semibold text-ink/65">
                  {profile.referralCode}
                </span>
              }
              onClick={() => setActiveSheet("account")}
            />
          </div>
        </section>

        {/* ── CONCEPT B DETAILS: "APP & SUPPORT" Grouped Card ── */}
        <section aria-labelledby="profile-group-app">
          <p
            id="profile-group-app"
            className="font-mono-num mb-2 px-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink/48"
          >
            App &amp; Support
          </p>
          <div className="divide-y divide-ink/[0.06] overflow-hidden rounded-[22px] border border-ink/[0.08] bg-white shadow-[0_8px_24px_-18px_rgba(6,28,20,0.2)]">
            <SettingsRowButton
              icon={<SlidersOutlineIcon />}
              label="Haptics & Low Data"
              onClick={() => setActiveSheet("preferences")}
            />

            <Link
              href="/help"
              data-haptic="navigation"
              className="flex min-h-[54px] w-full items-center gap-3.5 px-4 py-3 text-left transition active:bg-[#f7f6f2]"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center text-ink/75">
                <HelpCircleOutlineIcon />
              </span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">
                Help &amp; Support
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-ink/52">
                <span className="h-1.5 w-1.5 rounded-full bg-green" />
                Live desk
              </span>
              <ChevronRight />
            </Link>

            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="flex min-h-[54px] w-full items-center gap-3.5 px-4 py-3 text-left text-danger transition active:bg-danger/[0.05] disabled:opacity-55"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center text-danger">
                <LogoutOutlineIcon />
              </span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">
                {signingOut ? "Signing out…" : "Sign Out"}
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* Native Top-Layer Bottom Sheet Modal for each Profile Setting */}
      <dialog
        ref={dialogRef}
        {...closedByProps}
        aria-labelledby={sheetTitleId}
        onClose={() => {
          if (dialogRef.current) dialogRef.current.returnValue = "";
          setActiveSheet(null);
        }}
        className="dg-slip-modal"
      >
        {selected && (
          <div
            ref={surfaceRef}
            className="flex max-h-[min(92dvh,calc(100dvh-12px))] w-full flex-col overflow-hidden rounded-t-[26px] border border-ink/[0.1] bg-[#f7f6f2] shadow-[0_-16px_48px_-14px_rgba(4,28,19,0.42)]"
            style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-ink/[0.08] bg-white px-4 pb-3.5 pt-4">
              <div className="min-w-0">
                <p className="font-mono-num text-[9.5px] font-semibold uppercase tracking-[0.15em] text-green">
                  {selected.eyebrow}
                </p>
                <h1
                  id={sheetTitleId}
                  className="mt-0.5 truncate text-[16.5px] font-bold tracking-[-0.02em] text-ink"
                >
                  {selected.title}
                </h1>
              </div>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label="Close setting sheet"
                className="pressable grid h-9 w-9 shrink-0 place-items-center rounded-full border border-ink/[0.1] bg-[#f7f6f2] text-ink/70 transition hover:bg-white hover:text-ink"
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
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-4">
              <div className="space-y-3 [&_.surface]:shadow-none">
                {selected.content}
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

function SettingsRowButton({
  icon,
  label,
  trailing,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  trailing?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-haptic="selection"
      className="flex min-h-[54px] w-full items-center gap-3.5 px-4 py-3 text-left transition active:bg-[#f7f6f2]"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center text-ink/75">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">
        {label}
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
      <ChevronRight />
    </button>
  );
}

function ChevronRight() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-ink/32"
      aria-hidden
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function UserOutlineIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 19.5c1.5-3.2 4-4.7 7-4.7s5.5 1.5 7 4.7" />
    </svg>
  );
}

function LockOutlineIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="11" width="16" height="10" rx="2.5" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function MailOutlineIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

function BankOutlineIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M2 18h20M12 3 3 8h18l-9-5Z" />
    </svg>
  );
}

function IdTagOutlineIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M7.5 10.5h9M7.5 14h5" />
    </svg>
  );
}

function SlidersOutlineIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 7h9M17 7h3M4 17h4M12 17h8" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  );
}

function HelpCircleOutlineIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.2 9.2a3 3 0 0 1 5.6 1.1c0 2-2.8 2.4-2.8 3.9" />
      <circle cx="12" cy="17.3" r="0.6" fill="currentColor" />
    </svg>
  );
}

function LogoutOutlineIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </svg>
  );
}
