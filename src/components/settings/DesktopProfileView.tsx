"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { performClientLogout } from "@/lib/auth/client-logout";
import { cn } from "@/lib/cn";
import { resolveAuthDestination } from "@/lib/domains";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import type { DedicatedAccountInfo } from "@/components/settings/DedicatedAccountCard";

type PanelKey =
  | "personal"
  | "pin"
  | "twofa"
  | "banking"
  | "account"
  | "preferences";

function formatAccountDigits(num: string): string {
  const digits = num.replace(/\D/g, "");
  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return num;
}

function tierBadgeLabel(tier: string): string {
  if (!tier || tier === "T0") return "Standard Tier";
  if (tier === "T1") return "Tier 1 Verified";
  if (tier === "T2") return "Tier 2 Verified";
  if (tier === "T3") return "Tier 3 Verified";
  return `${tier} Verified`;
}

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
  memberSince: string;
  personalPanel: ReactNode;
  pinPanel: ReactNode;
  twofaPanel: ReactNode;
  bankingPanel: ReactNode;
  preferencesPanel: ReactNode;
  accountPanel: ReactNode;
}) {
  const prefersReduced = useReducedMotion();
  const [active, setActive] = useState<PanelKey>("personal");
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const displayName = profile.name?.trim() || "DataGrid Member";
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0] || "")
      .join("")
      .toUpperCase() || "DG";
  const formattedPhone =
    formatPhoneDisplay(profile.phoneLocal) || profile.phoneLocal;
  const ninLinked =
    Boolean(profile.virtualAccount) || profile.kycStatus === "APPROVED";

  async function copyAccount() {
    const acct = profile.virtualAccount?.accountNumber;
    if (!acct) return;
    try {
      await navigator.clipboard.writeText(acct);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 1800);
    } catch {
      /* ignore */
    }
  }

  async function copyReferral() {
    try {
      await navigator.clipboard.writeText(profile.referralCode);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      /* ignore */
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await performClientLogout(
      "/api/auth/logout",
      resolveAuthDestination("/login")
    );
  }

  const panels: Record<
    PanelKey,
    { eyebrow: string; title: string; subtitle: string; node: ReactNode }
  > = {
    personal: {
      eyebrow: "Identity & Contact",
      title: "Personal Details",
      subtitle: "Manage your display name and verified email used for receipts and 2FA.",
      node: personalPanel,
    },
    pin: {
      eyebrow: "Purchase Protection",
      title: "Transaction PIN",
      subtitle: "4-digit PIN required to authorize transfers, data, bills, and identity checks.",
      node: pinPanel,
    },
    twofa: {
      eyebrow: "Sign-In Security",
      title: "Email Two-Factor (2FA)",
      subtitle: "Add an extra email verification step when logging in from a new device.",
      node: twofaPanel,
    },
    banking: {
      eyebrow: "Dedicated Funding Account",
      title: "Bank Account & NIN",
      subtitle: "Your permanent PalmPay virtual account linked in your own legal name.",
      node: bankingPanel,
    },
    account: {
      eyebrow: "Standing & Activity",
      title: "Account & Referral Details",
      subtitle: "KYC verification tier, session history, and referral code.",
      node: accountPanel,
    },
    preferences: {
      eyebrow: "App Experience",
      title: "Haptics & Low-Data Mode",
      subtitle: "Tune tactile touch feedback and bandwidth optimizations across DataGrid.",
      node: preferencesPanel,
    },
  };

  const current = panels[active];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-7 py-6 xl:px-9">
      {/* ── CONCEPT C DESKTOP: Radiant Forest-Emerald Aurora Canopy + Overlapping Account & KPI Strip ── */}
      <div>
        <section
          aria-label="Profile identity overview"
          className="relative overflow-hidden rounded-[28px] px-7 pb-14 pt-7 text-white shadow-[0_24px_54px_-28px_rgba(4,28,19,0.85)]"
          style={{
            background:
              "radial-gradient(circle at 86% 14%, rgba(28, 178, 110, 0.36), transparent 46%), radial-gradient(circle at 12% 85%, rgba(16, 134, 83, 0.22), transparent 50%), linear-gradient(155deg, #083927 0%, #05251a 56%, #031911 100%)",
          }}
        >
          {/* Decorative security aurora rings */}
          <div
            aria-hidden
            className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full border border-white/[0.06]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-2 -top-6 h-44 w-44 rounded-full border border-white/[0.05]"
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
            {/* Left: Sculpted Gold-Emerald Avatar + Identity */}
            <div className="flex min-w-0 items-center gap-4">
              <span className="font-mono-num grid h-16 w-16 shrink-0 place-items-center rounded-full border-2 border-[#4ade80]/55 bg-gradient-to-br from-[#eab85c] via-[#d89d3a] to-[#b87b1e] text-xl font-bold text-white shadow-[0_0_28px_-4px_rgba(74,222,128,0.55)]">
                {initials}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="truncate text-[24px] font-bold leading-tight tracking-[-0.025em] text-white">
                    {displayName}
                  </h1>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold backdrop-blur-md",
                      profile.isActive
                        ? "border-emerald-300/25 bg-white/[0.1] text-[#bbf7d0]"
                        : "border-amber-300/35 bg-amber-400/15 text-amber-100"
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        profile.isActive ? "bg-[#4ade80]" : "bg-amber-400"
                      )}
                    />
                    {profile.isActive ? "Account Active" : "Restricted"}
                  </span>
                </div>
                <p className="font-mono-num mt-1 text-xs text-white/70">
                  {formattedPhone} · {tierBadgeLabel(profile.kycTier)} · Member since{" "}
                  {memberSince}
                </p>
              </div>
            </div>

            {/* Right: Frosted Dark-Glass Security Health Console */}
            <div className="flex flex-wrap items-center gap-4 rounded-[20px] border border-white/14 bg-white/[0.07] px-4 py-3 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActive("pin")}
                  className={cn(
                    "pressable font-mono-num inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
                    profile.pinHash
                      ? "border-emerald-300/25 bg-emerald-400/12 text-[#bbf7d0] hover:bg-emerald-400/20"
                      : "border-amber-300/30 bg-amber-400/15 text-amber-200"
                  )}
                >
                  PIN {profile.pinHash ? "✓" : "!"}
                </button>
                <button
                  type="button"
                  onClick={() => setActive("twofa")}
                  className={cn(
                    "pressable font-mono-num inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
                    profile.totpEnabled
                      ? "border-emerald-300/25 bg-emerald-400/12 text-[#bbf7d0] hover:bg-emerald-400/20"
                      : "border-white/16 bg-white/[0.06] text-white/75 hover:bg-white/[0.12]"
                  )}
                >
                  2FA {profile.totpEnabled ? "✓" : "Off"}
                </button>
                <button
                  type="button"
                  onClick={() => setActive("banking")}
                  className={cn(
                    "pressable font-mono-num inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
                    ninLinked
                      ? "border-emerald-300/25 bg-emerald-400/12 text-[#bbf7d0] hover:bg-emerald-400/20"
                      : "border-amber-300/30 bg-amber-400/15 text-amber-200"
                  )}
                >
                  NIN {ninLinked ? "✓" : "!"}
                </button>
              </div>

              <div className="h-7 w-px bg-white/14" aria-hidden />

              <div className="w-[126px]">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="font-mono-num text-white/58">Security</span>
                  <span className="font-mono-num font-bold text-[#86efac]">
                    {completion}% {completion >= 80 ? "Strong" : "Setup"}
                  </span>
                </div>
                <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-white/16">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#22c55e] to-[#86efac] transition-[width] duration-500"
                    style={{ width: `${Math.max(12, completion)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Overlapping Floating Dedicated Funding Account + Live Metrics Strip */}
        <section
          aria-label="Dedicated funding account and summary metrics"
          className="relative z-10 mx-6 -mt-8 grid items-center gap-5 rounded-[24px] border border-ink/[0.08] bg-white px-6 py-4 shadow-[0_20px_44px_-24px_rgba(4,28,19,0.28)] lg:grid-cols-12"
        >
          {/* Left: Dedicated NUBAN */}
          <div className="flex items-center justify-between gap-4 lg:col-span-5 lg:border-r lg:border-ink/[0.07] lg:pr-6">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-xs font-bold tracking-[-0.01em] text-ink">
                  Dedicated Funding Account
                </p>
                <span className="font-mono-num rounded-full bg-green/[0.09] px-2 py-0.5 text-[9.5px] font-bold text-green">
                  {profile.virtualAccount?.bankName || "PalmPay"}
                </span>
              </div>
              {profile.virtualAccount ? (
                <>
                  <p className="font-mono-num mt-1.5 text-[22px] font-bold leading-none tracking-[0.04em] text-ink">
                    {formatAccountDigits(profile.virtualAccount.accountNumber)}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-ink/52">
                    {profile.virtualAccount.accountName}
                  </p>
                </>
              ) : (
                <p className="mt-1.5 text-xs text-ink/58">
                  Link your NIN or BVN to activate your dedicated NUBAN.
                </p>
              )}
            </div>

            {profile.virtualAccount ? (
              <button
                type="button"
                onClick={copyAccount}
                className="pressable inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0e5a3b] to-[#168653] px-4 text-xs font-bold text-white shadow-[0_8px_18px_-10px_rgba(14,90,59,0.85)] transition hover:brightness-110"
              >
                <span>{copiedAccount ? "Copied ✓" : "Copy"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActive("banking")}
                className="pressable inline-flex h-9 shrink-0 items-center rounded-full bg-[#083826] px-4 text-xs font-bold text-white"
              >
                Set up
              </button>
            )}
          </div>

          {/* Right: Crisp Live Metrics + Referral Copy Pill */}
          <div className="flex flex-wrap items-center justify-between gap-4 lg:col-span-7">
            <div className="grid flex-1 grid-cols-4 gap-3">
              <Link href="/history" className="group">
                <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-ink/48">
                  Orders
                </p>
                <p className="font-mono-num mt-0.5 text-lg font-bold text-ink transition group-hover:text-green">
                  {profile._count.transactions}
                </p>
              </Link>
              <Link href="/analytics" className="group">
                <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-ink/48">
                  Lifetime
                </p>
                <p className="font-mono-num mt-0.5 text-lg font-bold text-ink transition group-hover:text-green">
                  {formatNaira(profile.lifetimeVolume, { compact: true })}
                </p>
              </Link>
              <Link href="/schedules" className="group">
                <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-ink/48">
                  Auto-Pay
                </p>
                <p className="font-mono-num mt-0.5 text-lg font-bold text-ink transition group-hover:text-green">
                  {profile._count.schedules}
                </p>
              </Link>
              <Link href="/referrals" className="group">
                <p className="font-mono-num text-[9.5px] uppercase tracking-wider text-ink/48">
                  Referrals
                </p>
                <p className="font-mono-num mt-0.5 text-lg font-bold text-ink transition group-hover:text-green">
                  {profile._count.referrals}
                </p>
              </Link>
            </div>

            <button
              type="button"
              onClick={copyReferral}
              className="pressable inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-ink/[0.1] bg-[#f7f6f2] px-3.5 text-xs font-semibold text-ink/80 transition hover:border-green/40 hover:bg-white hover:text-green"
            >
              <span className="text-[10.5px] text-ink/48">Ref:</span>
              <span className="font-mono-num font-bold text-ink">
                {profile.referralCode}
              </span>
              <span className="text-[10.5px] font-semibold text-green">
                {copiedRef ? "✓" : "Copy"}
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* ── CONCEPT B DESKTOP SPLIT: Grouped Settings Rail (Left) + Active Detail Studio (Right) ── */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left Navigation Rail */}
        <aside className="space-y-5 lg:sticky lg:top-[76px] lg:col-span-4">
          {/* Group 1: ACCOUNT & SECURITY */}
          <div>
            <p className="font-mono-num mb-2 px-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink/48">
              Account &amp; Security
            </p>
            <div className="divide-y divide-ink/[0.06] overflow-hidden rounded-[22px] border border-ink/[0.08] bg-white shadow-[0_8px_24px_-18px_rgba(6,28,20,0.18)]">
              <DesktopNavRow
                active={active === "personal"}
                icon={<UserIcon />}
                label="Personal Details"
                onClick={() => setActive("personal")}
              />
              <DesktopNavRow
                active={active === "pin"}
                icon={<LockIcon />}
                label="Transaction PIN"
                badge={profile.pinHash ? "Protected" : "Not set"}
                badgeTone={profile.pinHash ? "muted" : "warn"}
                onClick={() => setActive("pin")}
              />
              <DesktopNavRow
                active={active === "twofa"}
                icon={<MailIcon />}
                label="Email 2FA"
                badge={profile.totpEnabled ? "Enabled" : "Off"}
                badgeTone={profile.totpEnabled ? "good" : "muted"}
                onClick={() => setActive("twofa")}
              />
              <DesktopNavRow
                active={active === "banking"}
                icon={<BankIcon />}
                label="Bank Account & NIN"
                badge={ninLinked ? "Linked" : "Set up"}
                badgeTone={ninLinked ? "good" : "warn"}
                onClick={() => setActive("banking")}
              />
              <DesktopNavRow
                active={active === "account"}
                icon={<IdCardIcon />}
                label="Account & Referral"
                badge={profile.referralCode}
                badgeTone="pill"
                onClick={() => setActive("account")}
              />
            </div>
          </div>

          {/* Group 2: APP & SUPPORT */}
          <div>
            <p className="font-mono-num mb-2 px-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink/48">
              App &amp; Support
            </p>
            <div className="divide-y divide-ink/[0.06] overflow-hidden rounded-[22px] border border-ink/[0.08] bg-white shadow-[0_8px_24px_-18px_rgba(6,28,20,0.18)]">
              <DesktopNavRow
                active={active === "preferences"}
                icon={<SlidersIcon />}
                label="Haptics & Low Data"
                onClick={() => setActive("preferences")}
              />
              <Link
                href="/help"
                className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[#faf9f6]"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center text-ink/70">
                  <HelpIcon />
                </span>
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">
                  Help &amp; Support
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-[11.5px] font-medium text-ink/52">
                  <span className="h-1.5 w-1.5 rounded-full bg-green" />
                  Live desk
                </span>
                <Chevron />
              </Link>
              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOut}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left text-danger transition hover:bg-danger/[0.04] disabled:opacity-55"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center text-danger">
                  <LogoutIcon />
                </span>
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">
                  {signingOut ? "Signing out…" : "Sign Out"}
                </span>
              </button>
            </div>
          </div>
        </aside>

        {/* Right Detail Studio Card */}
        <section
          aria-live="polite"
          className="min-w-0 rounded-[26px] border border-ink/[0.08] bg-white p-6 shadow-[0_14px_34px_-22px_rgba(6,28,20,0.2)] lg:col-span-8"
        >
          <div className="border-b border-ink/[0.07] pb-4">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-green">
              {current.eyebrow}
            </p>
            <h2 className="mt-1 text-[20px] font-bold tracking-[-0.02em] text-ink">
              {current.title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink/55">
              {current.subtitle}
            </p>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={active}
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 space-y-4 [&_.surface]:border-0 [&_.surface]:bg-transparent [&_.surface]:p-0 [&_.surface]:shadow-none"
            >
              {current.node}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>
    </div>
  );
}

function DesktopNavRow({
  active,
  icon,
  label,
  badge,
  badgeTone = "muted",
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  badge?: string;
  badgeTone?: "good" | "warn" | "muted" | "pill";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left transition",
        active ? "bg-green/[0.06]" : "hover:bg-[#faf9f6]"
      )}
    >
      {active && (
        <span
          aria-hidden
          className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-green"
        />
      )}
      <span
        className={cn(
          "grid h-8 w-8 shrink-0 place-items-center transition-colors",
          active ? "text-green" : "text-ink/70"
        )}
      >
        {icon}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[13.5px] transition-colors",
          active ? "font-bold text-green" : "font-medium text-ink"
        )}
      >
        {label}
      </span>
      {badge && (
        <span
          className={cn(
            "shrink-0 text-[11.5px]",
            badgeTone === "good" && "font-medium text-green",
            badgeTone === "warn" && "font-semibold text-amber-700",
            badgeTone === "muted" && "font-medium text-ink/50",
            badgeTone === "pill" &&
              "font-mono-num rounded-full bg-[#f5f4ef] px-2 py-0.5 text-[10px] font-semibold text-ink/65"
          )}
        >
          {badge}
        </span>
      )}
      <Chevron active={active} />
    </button>
  );
}

function Chevron({ active }: { active?: boolean }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("shrink-0", active ? "text-green" : "text-ink/30")}
      aria-hidden
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 19.5c1.5-3.2 4-4.7 7-4.7s5.5 1.5 7 4.7" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="11" width="16" height="10" rx="2.5" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

function BankIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M2 18h20M12 3 3 8h18l-9-5Z" />
    </svg>
  );
}

function IdCardIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M7.5 10.5h9M7.5 14h5" />
    </svg>
  );
}

function SlidersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 7h9M17 7h3M4 17h4M12 17h8" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.2 9.2a3 3 0 0 1 5.6 1.1c0 2-2.8 2.4-2.8 3.9" />
      <circle cx="12" cy="17.3" r="0.6" fill="currentColor" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </svg>
  );
}
