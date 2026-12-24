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
import { HideBalanceToggle } from "@/components/settings/HideBalanceToggle";
import { ThemeSetting } from "@/components/settings/ThemeSetting";
import { MobileProfileView } from "@/components/settings/MobileProfileView";
import { ProfileEditor } from "@/components/settings/ProfileEditor";
import { CopyButton } from "@/components/settings/SettingsUI";
import { tierLabel } from "@/components/settings/profile";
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
        googleSub: true,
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
  // The Google subject id stays on the server; the page only needs a yes/no.
  const { googleSub, ...rest } = user;
  return {
    ...rest,
    googleLinked: Boolean(googleSub),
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

  const pinNode = <PinSettings hasPin={profile.pinHash} />;

  const twofaNode = (
    <Email2faSettings enabled={profile.totpEnabled} email={profile.email} />
  );

  const preferencesNode = (
    <>
      <ThemeSetting />
      <HapticsToggle />
      <LowDataToggle />
      <HideBalanceToggle />
    </>
  );

  const accountNode = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-control bg-well p-4">
        <div className="min-w-0">
          <p className="text-xs text-ink/65">Referral code</p>
          <p className="num break-all text-lg font-bold tracking-[0.04em] text-ink">
            {profile.referralCode}
          </p>
        </div>
        <CopyButton value={profile.referralCode} label="Copy referral code" />
      </div>
      <dl className="divide-y divide-line text-[13px]">
        <DetailRow label="Verification tier" value={tierLabel(profile.kycTier)} />
        <DetailRow
          label="Verification status"
          value={profile.kycStatus === "NONE" ? "Not submitted" : sentence(profile.kycStatus)}
        />
        <DetailRow label="Member since" value={formatDate(profile.createdAt)} />
        <DetailRow
          label="Last sign-in"
          value={
            profile.lastLoginAt
              ? formatDateTime(profile.lastLoginAt)
              : "Not recorded"
          }
        />
        <DetailRow label="Open support tickets" value={String(profile._count.tickets)} />
        <DetailRow label="Active API keys" value={String(profile.activeApiKeys)} />
      </dl>
    </div>
  );

  // Offer the Google row only where Google sign-in exists.
  const showGoogle = Boolean(
    profile.googleLinked ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      process.env.GOOGLE_CLIENT_ID
  );

  return (
    <>
      <h1 className="sr-only">Profile and security</h1>
      <MobileOnly>
        <MobileProfileView
          profile={profile}
          completion={completion}
          personalSheet={personalNode}
          pinSheet={pinNode}
          twofaSheet={twofaNode}
          bankingSheet={bankingNode}
          preferences={preferencesNode}
          accountSheet={accountNode}
          showGoogle={showGoogle}
        />
      </MobileOnly>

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
          showGoogle={showGoogle}
        />
      </DesktopOnly>
    </>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="text-ink/65">{label}</dt>
      <dd className="num text-right font-semibold text-ink">{value}</dd>
    </div>
  );
}

function sentence(value: string) {
  const text = value.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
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
