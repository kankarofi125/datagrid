"use client";

import { useState, type FormEvent } from "react";
import { PasswordField } from "@/components/admin/PasswordField";
import { Notice } from "@/components/admin/tables";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Sheet } from "@/components/ui/Sheet";

export type AccessRequest =
  | { kind: "add" }
  | { kind: "reset"; id: string; name: string };

type Access = { username: string; password: string };

/** Adds an admin or resets one's password, then shows the starting password once. */
export function AdminAccessSheet({
  request,
  onClose,
  onDone,
}: {
  request: AccessRequest | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const adding = request?.kind === "add";
  return (
    <Sheet
      open={request !== null}
      onClose={onClose}
      title={adding ? "Add an admin" : "Reset password"}
    >
      {request ? <AccessForm request={request} onClose={onClose} onDone={onDone} /> : null}
    </Sheet>
  );
}

function AccessForm({
  request,
  onClose,
  onDone,
}: {
  request: AccessRequest;
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [role, setRole] = useState("ADMIN");
  const [currentPassword, setCurrentPassword] = useState("");
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [access, setAccess] = useState<Access | null>(null);
  const adding = request.kind === "add";

  if (access) return <AccessDetails access={access} onClose={onClose} />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/team", {
        method: adding ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          adding
            ? { name, username, role, currentPassword }
            : { id: request.id, currentPassword }
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ message: data.error || "That did not work. Try again.", field: data.field });
        return;
      }
      setAccess(data);
      onDone();
    } catch {
      setError({ message: "Could not reach DataGrid. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  const errorFor = (field: string) => (error?.field === field ? error.message : undefined);
  const ready = currentPassword && (!adding || (name.trim() && username.trim()));

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {adding ? (
        <>
          <Input
            name="admin-name"
            label="Full name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            maxLength={80}
            error={errorFor("name")}
          />
          <Input
            name="new-admin-username"
            label="Username"
            hint="They sign in with this. Capitals do not matter."
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={32}
            error={errorFor("username")}
          />
          <Select
            name="admin-role"
            label="Access"
            value={role}
            onChange={(event) => setRole(event.target.value)}
            hint={
              role === "ADMIN"
                ? "Runs daily work and can switch things on and off. Cannot change prices, manage admins, payment gateways or financial settings."
                : "Full control, including prices, admins, payment gateways and financial settings."
            }
          >
            <option value="ADMIN">Admin</option>
            <option value="SUPER_ADMIN">Super admin</option>
          </Select>
        </>
      ) : (
        <p className="text-sm leading-relaxed text-ink/72">
          <span className="font-semibold text-ink">{request.name}</span> gets a new starting
          password and is signed out on every device.
        </p>
      )}
      <PasswordField
        id="confirm-own-password"
        label="Your own password"
        hint="To confirm it is you."
        value={currentPassword}
        onChange={setCurrentPassword}
        autoComplete="current-password"
        error={errorFor("currentPassword")}
      />
      <Notice tone="danger">{error && !error.field ? error.message : null}</Notice>
      <Button type="submit" fullWidth loading={busy} disabled={busy || !ready}>
        {adding ? "Add admin" : "Reset password"}
      </Button>
    </form>
  );
}

function AccessDetails({ access, onClose }: { access: Access; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `Address: ${window.location.origin}\nUsername: ${access.username}\nPassword: ${access.password}`
      );
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rise-group space-y-4">
      <Notice tone="warning">
        This password is shown only once. Copy it now and send it to them privately.
      </Notice>
      <dl className="divide-y divide-line rounded-control bg-well px-4">
        <div className="py-3">
          <dt className="text-xs text-ink/60">Username</dt>
          <dd className="mt-0.5 break-all text-base font-semibold text-ink">{access.username}</dd>
        </div>
        <div className="py-3">
          <dt className="text-xs text-ink/60">Starting password</dt>
          <dd className="font-code mt-0.5 break-all text-lg font-semibold text-ink">{access.password}</dd>
        </div>
      </dl>
      <p className="text-[13px] leading-relaxed text-ink/65">
        Ask them to sign in and choose their own password on this page.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button onClick={copy} className="sm:flex-1">
          <Icon name={copied ? "check" : "copy"} size={16} className={copied ? "pop [--i:0]" : undefined} />
          {copied ? "Copied" : "Copy sign-in details"}
        </Button>
        <Button variant="ghost" onClick={onClose} className="sm:flex-1">
          Done
        </Button>
      </div>
    </div>
  );
}
