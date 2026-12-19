import { redirect } from "next/navigation";
import {
  getRequestHostFromHeaders,
  getSession,
} from "@/lib/auth/session";
import { resolveAuthDestination } from "@/lib/domains";
import { prisma } from "@/lib/db";
import { cached, CacheKeys } from "@/lib/cache";
import { PinSettings } from "@/components/auth/PinSettings";
import { Email2faSettings } from "@/components/auth/Email2faSettings";
import { DedicatedAccountCard } from "@/components/settings/DedicatedAccountCard";
import { DesktopProfileView } from "@/components/settings/DesktopProfileView";
import { HapticsToggle } from "@/components/settings/HapticsToggle";
import { LowDataToggle } from "@/components/settings/LowDataToggle";
import { MobileProfileView } from "@/components/settings/MobileProfileView";
import { ProfileEditor } from "@/components/settings/ProfileEditor";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";

async function loadProfile(userId: string) {
  const [user, activeApiKeys] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        phoneLocal: true,
        referralCode: true,
        kycTier: true,
        kycStatus: true,
        role: true,
        lifetimeVolume: true,
        pinHash: true,
        totpEnabled: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        virtualAccounts: {
          where: { provider: "PAYRANT", isActive: true },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            accountNumber: true,
            bankName: true,
            accountName: true,
            provider: true,
          },
        },
        _count: {
          select: {
            transactions: true,
            beneficiaries: true,
            schedules: true,
            referrals: true,
            tickets: true,
          },
        },
      },
    }),
    prisma.apiKey.count({ where: { userId, revokedAt: null } }),
  ]);

  if (!user) return null;
  const va = user.virtualAccounts[0] ?? null;
  return {
    ...user,
    virtualAccount: va,
    lifetimeVolume: Number(user.lifetimeVolume),
    pinHash: Boolean(user.pinHash),
    lastLoginAt: user.lastLoginAt?.toISOString() || null,
    createdAt: user.createdAt.toISOString(),
    activeApiKeys,
  };
}

export default async function SettingsPage() {
  const [session, host] = await Promise.all([
    getSession(),
    getRequestHostFromHeaders(),
  ]);
  const loginDest = resolveAuthDestination("/login", host);
  if (!session.userId) redirect(loginDest);

  const profile = await cached(
    CacheKeys.userProfile(session.userId),
    () => loadProfile(session.userId!),
    { ttl: 15, staleTtl: 30 }
  );
  if (!profile) redirect(loginDest);

  const completionParts = [
    Boolean(profile.name),
    Boolean(profile.email),
    profile.pinHash,
    profile.kycStatus === "APPROVED" || Boolean(profile.virtualAccount),
    profile.totpEnabled,
  ];
  const completion = Math.round(
    (completionParts.filter(Boolean).length / completionParts.length) * 100
  );

  const personalNode = (
    <ProfileEditor
      initialName={profile.name || ""}
      initialEmail={profile.email || ""}
      embedded
    />
  );

  const bankingNode = (
    <DedicatedAccountCard
      initialAccount={profile.virtualAccount}
      initialName={profile.name || ""}
      initialEmail={profile.email || ""}
      embedded
    />
  );

  const pinNode = (
    <section className="surface p-4">
      <PinSettings hasPin={profile.pinHash} />
    </section>
  );

  const twofaNode = (
    <section className="surface p-4">
      <Email2faSettings enabled={profile.totpEnabled} email={profile.email} />
    </section>
  );

  const preferencesNode = (
    <section className="surface p-4">
      <div className="space-y-3">
        <HapticsToggle />
        <LowDataToggle />
      </div>
    </section>
  );

  const accountNode = (
    <div className="space-y-4">
      <section className="surface p-4">
        <SectionTitle kicker="Account standing" title="Verification status" />
        <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
          <StatusRow
            label="KYC tier"
            value={profile.kycTier}
            good={profile.kycTier !== "T0"}
          />
          <StatusRow
            label="KYC status"
            value={profile.kycStatus}
            good={profile.kycStatus === "APPROVED"}
          />
          <StatusRow
            label="Transaction PIN"
            value={profile.pinHash ? "Protected" : "Not set"}
            good={profile.pinHash}
          />
          <StatusRow
            label="Email 2FA"
            value={profile.totpEnabled ? "Enabled" : "Not enabled"}
            good={profile.totpEnabled}
          />
        </div>
      </section>

      <section className="surface p-4">
        <SectionTitle kicker="Account record" title="Your details" />
        <dl className="mt-3 divide-y divide-line border-t border-line text-xs">
          <DetailRow label="Referral code" value={profile.referralCode} mono />
          <DetailRow label="Member since" value={formatDate(profile.createdAt)} />
          <DetailRow
            label="Last sign-in"
            value={
              profile.lastLoginAt
                ? formatDateTime(profile.lastLoginAt)
                : "Not recorded"
            }
          />
          <DetailRow
            label="Open support tickets"
            value={String(profile._count.tickets)}
          />
          <DetailRow
            label="Active API keys"
            value={String(profile.activeApiKeys)}
          />
        </dl>
      </section>
    </div>
  );

  return (
    <>
      {/* ── MOBILE (<lg): Unified Floating AppTopBar + C + B Hybrid Profile ── */}
      <MobileOnly>
        <MobileProfileView
          profile={profile}
          completion={completion}
          personalSheet={personalNode}
          pinSheet={pinNode}
          twofaSheet={twofaNode}
          bankingSheet={bankingNode}
          preferencesSheet={preferencesNode}
          accountSheet={accountNode}
        />
      </MobileOnly>

      {/* ── DESKTOP (lg+): Matching C + B Aurora Profile & Interactive Studio ── */}
      <DesktopOnly>
        <DesktopProfileView
          profile={profile}
          completion={completion}
          memberSince={formatDate(profile.createdAt)}
          personalPanel={personalNode}
          pinPanel={pinNode}
          twofaPanel={twofaNode}
          bankingPanel={bankingNode}
          preferencesPanel={preferencesNode}
          accountPanel={accountNode}
        />
      </DesktopOnly>
    </>
  );
}

function SectionTitle({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div>
      <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green">
        {kicker}
      </p>
      <h2 className="mt-1 text-base font-semibold">{title}</h2>
    </div>
  );
}

function StatusRow({
  label,
  value,
  good,
}: {
  label: string;
  value: string;
  good: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-ink/[0.04] px-3.5 py-2.5">
      <span className="text-xs font-medium text-ink/65">{label}</span>
      <span
        className={`font-mono-num text-[11px] font-semibold ${
          good ? "text-green" : "text-amber-ink"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="text-ink/58">{label}</dt>
      <dd
        className={`text-right font-medium ${
          mono ? "font-mono-num text-green" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-NG", {
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
