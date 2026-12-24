"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AdminAccessSheet, type AccessRequest } from "@/components/admin/AdminAccessSheet";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { TeamSkeleton } from "@/components/admin/ConfigSkeletons";
import { PasswordField } from "@/components/admin/PasswordField";
import {
  ConfirmDialog,
  LoadError,
  Notice,
  type ConfirmRequest,
} from "@/components/admin/tables";
import { AdminPanel } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PASSWORD_MIN, passwordProblem } from "@/lib/auth/password-policy";

type Admin = {
  id: string;
  name: string | null;
  username: string | null;
  role: "ADMIN" | "SUPER_ADMIN";
  isActive: boolean;
  lastLoginAt: string | null;
  startingPassword: boolean;
};
type Team = { me: Admin; admins: Admin[] | null };

const lastSeen = (iso: string | null) =>
  iso
    ? `Last sign-in ${new Date(iso).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Lagos",
      })}`
    : "Has not signed in yet";

export default function AdminTeamPage() {
  const [team, setTeam] = useState<Team | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    fetch("/api/admin/team")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        setTeam(data);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(load, [load]);

  if (!team) {
    return failed ? (
      <LoadError
        title="Admins could not load"
        message="Check your connection and try again."
        onRetry={load}
      />
    ) : (
      <TeamSkeleton />
    );
  }

  return (
    <div className="rise-group">
      <AdminPageHeader title="Admin access" />
      <div className="bento items-start xl:grid-cols-12">
        <div className={team.admins ? "min-w-0 xl:col-span-4" : "min-w-0 xl:col-span-6"}>
          <OwnPassword me={team.me} onChanged={load} />
        </div>
        {team.admins ? (
          <div className="min-w-0 xl:col-span-8">
            <AdminList admins={team.admins} meId={team.me.id} onChanged={load} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function OwnPassword({ me, onChanged }: { me: Admin; onChanged: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setErrors({});
    setSaved(false);
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const problem = passwordProblem(next, me);
    if (problem) return setErrors({ newPassword: problem });
    if (next !== repeat) return setErrors({ repeat: "The two passwords do not match." });

    setBusy(true);
    setErrors({});
    try {
      const res = await fetch("/api/admin/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors({ [data.field || "form"]: data.error || "That did not work. Try again." });
        return;
      }
      setCurrent("");
      setNext("");
      setRepeat("");
      setSaved(true);
      onChanged();
    } catch {
      setErrors({ form: "Could not reach DataGrid. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminPanel
      title="Your password"
      description={`Signed in as ${me.username}. Changing it signs out your other devices.`}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {me.startingPassword ? (
          <Notice tone="warning">
            You are using a starting password that someone else has seen. Choose your own.
          </Notice>
        ) : null}
        {/* Tells password managers which account this is. */}
        <input type="text" name="username" autoComplete="username" value={me.username ?? ""} readOnly hidden />
        <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-1">
          <PasswordField
            id="currentPassword"
            label="Current password"
            value={current}
            onChange={edit(setCurrent)}
            autoComplete="current-password"
            error={errors.currentPassword}
          />
          <PasswordField
            id="newPassword"
            label="New password"
            hint={`At least ${PASSWORD_MIN} characters. A few unrelated words work well.`}
            value={next}
            onChange={edit(setNext)}
            autoComplete="new-password"
            error={errors.newPassword}
          />
          <PasswordField
            id="repeatPassword"
            label="New password again"
            value={repeat}
            onChange={edit(setRepeat)}
            autoComplete="new-password"
            error={errors.repeat}
          />
        </div>
        <Notice tone="danger">{errors.form}</Notice>
        <Notice tone="success">
          {saved ? "Password changed. Your other devices are signed out." : null}
        </Notice>
        <Button type="submit" variant="secondary" className="max-sm:w-full" loading={busy} disabled={busy || !current || !next || !repeat}>
          Change password
        </Button>
      </form>
    </AdminPanel>
  );
}

function AdminList({
  admins,
  meId,
  onChanged,
}: {
  admins: Admin[];
  meId: string;
  onChanged: () => void;
}) {
  const [request, setRequest] = useState<AccessRequest | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function setActive(admin: Admin, isActive: boolean) {
    setError(null);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: admin.id, isActive }),
    }).catch(() => null);
    if (!res?.ok) {
      const data = await res?.json().catch(() => ({}));
      setError(data?.error || "That did not work. Try again.");
    }
    onChanged();
  }

  const askActive = (admin: Admin, name: string) =>
    setConfirm(
      admin.isActive
        ? {
            title: "Suspend this admin?",
            message: `${name} is signed out at once and cannot open the admin area until you reactivate them.`,
            confirmLabel: "Suspend",
            tone: "danger",
            onConfirm: () => void setActive(admin, false),
          }
        : {
            title: "Reactivate this admin?",
            message: `${name} can sign in to the admin area again.`,
            confirmLabel: "Reactivate",
            onConfirm: () => void setActive(admin, true),
          }
    );

  return (
    <>
      <AdminPanel
        title="Admins"
        flush
        actions={
          <Button size="sm" className="max-lg:h-11" onClick={() => setRequest({ kind: "add" })}>
            <Icon name="plus" size={16} />
            Add admin
          </Button>
        }
      >
        {error ? <Notice tone="danger" className="m-4">{error}</Notice> : null}
        <ul className="divide-y divide-line">
          {admins.map((admin) => {
            const name = admin.name || admin.username || "Admin";
            return (
              <li key={admin.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:px-5">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-ink">
                    <span className="break-words">{name}</span>
                    {admin.id === meId ? <span className="text-xs font-medium text-ink/65">You</span> : null}
                    {admin.isActive ? null : <StatusBadge status="SUSPENDED" size="xs" />}
                  </p>
                  <p className="mt-0.5 break-words text-xs text-ink/65">
                    {admin.username ?? "No username"} · {admin.role === "SUPER_ADMIN" ? "Super admin" : "Admin"} ·{" "}
                    {lastSeen(admin.lastLoginAt)}
                  </p>
                  {admin.startingPassword ? (
                    <p className="mt-0.5 text-xs font-medium text-warning">Still using the starting password</p>
                  ) : null}
                </div>
                {admin.id === meId ? null : (
                  <div className="flex flex-wrap gap-2">
                    {admin.username ? (
                      <Button
                        size="sm"
                        variant="soft"
                        className="max-lg:h-11"
                        aria-label={`Reset password for ${name}`}
                        onClick={() => setRequest({ kind: "reset", id: admin.id, name })}
                      >
                        Reset password
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant={admin.isActive ? "danger" : "secondary"}
                      className="max-lg:h-11"
                      aria-label={`${admin.isActive ? "Suspend" : "Reactivate"} ${name}`}
                      onClick={() => askActive(admin, name)}
                    >
                      {admin.isActive ? "Suspend" : "Reactivate"}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </AdminPanel>
      <div className="contents">
        <AdminAccessSheet request={request} onClose={() => setRequest(null)} onDone={onChanged} />
      </div>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
