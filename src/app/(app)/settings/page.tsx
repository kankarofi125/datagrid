import { redirect } from "next/navigation";
import {
  getRequestHostFromHeaders,
  getSession,
} from "@/lib/auth/session";
import { resolveAuthDestination } from "@/lib/domains";
import { loadProfile } from "@/lib/customer/profile";
import { PinSettings } from "@/components/auth/PinSettings";
import { Email2faSettings } from "@/components/auth/Email2faSettings";
import { DedicatedAccountCard } from "@/components/settings/DedicatedAccountCard";
import { HapticsToggle } from "@/components/settings/HapticsToggle";
import { LowDataToggle } from "@/components/settings/LowDataToggle";
import { HideBalanceToggle } from "@/components/settings/HideBalanceToggle";
import { ThemeSetting } from "@/components/settings/ThemeSetting";
import { ProfileView } from "@/components/settings/ProfileView";
import { ProfileEditor } from "@/components/settings/ProfileEditor";
import { CopyButton } from "@/components/settings/SettingsUI";
import { tierLabel } from "@/components/settings/profile";

export default async function SettingsPage() {
  const [session, host] = await Promise.all([
    getSession(),
    getRequestHostFromHeaders(),
  ]);
  const loginDest = resolveAuthDestination("/login", host);
  if (!session.userId) redirect(loginDest);

  const profile = await loadProfile(session.userId);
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
          <p className="display num break-all text-[22px] text-ink">
            {profile.referralCode}
          </p>
        </div>
        <CopyButton value={profile.referralCode} label="Copy referral code" className="bg-card" />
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
    <ProfileView
      profile={profile}
      completion={completion}
      memberSince={formatDate(profile.createdAt)}
      personalPanel={personalNode}
      pinPanel={pinNode}
      twofaPanel={twofaNode}
      bankingPanel={bankingNode}
      preferences={preferencesNode}
      accountPanel={accountNode}
      showGoogle={showGoogle}
    />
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
