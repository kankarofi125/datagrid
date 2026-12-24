"use client";

import { Suspense, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { AdminAuthSkeleton } from "@/components/auth/AuthPageSkeleton";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/Button";
import { FIELD_CONTROL_CLASS, FIELD_ERROR_CLASS, FieldLabel } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { MARKETING_ORIGIN, resolveAdminHomePath } from "@/lib/domains";

function AdminLoginForm() {
  const params = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const notice =
    params.get("session") === "expired"
      ? "Your staff session expired after 10 minutes of inactivity. Sign in again."
      : null;
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const canSubmit =
    username.trim().length > 0 && password.length > 0 && !busy;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || busyRef.current) return;

    busyRef.current = true;
    setBusy(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/admin/login", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          response.status >= 500
            ? "Staff sign-in is temporarily unavailable. Please try again."
            : data.error || "We could not verify those credentials."
        );
        return;
      }

      window.location.replace(resolveAdminHomePath());
    } catch {
      setError(
        "Could not reach DataGrid. Check your internet connection and try again."
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-8 text-ink">
      <main className="w-full max-w-[420px]">
        <div className="surface p-6 shadow-card! sm:p-8">
          <div className="flex items-center gap-2.5">
            <BrandLogo variant="lockup" priority />
            <span className="rounded-full bg-navy px-2.5 py-1 text-[11px] font-semibold leading-4 text-white">
              Admin
            </span>
          </div>

          <h1 className="mt-7 text-2xl font-semibold tracking-[-0.02em] text-navy">
            Staff sign in
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-ink/65">
            Use your assigned staff username and password.
          </p>

          {notice && (
            <div
              className="mt-4 flex items-start gap-2.5 rounded-control bg-warning-soft px-3.5 py-3 text-[13px] leading-relaxed text-warning"
              role="status"
            >
              <Icon name="clock" size={16} className="mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={submit} className="mt-6" aria-busy={busy} noValidate>
            <div className="space-y-4">
              <CredentialField
                id="admin-username"
                label="Staff username"
                value={username}
                onChange={(value) => {
                  setUsername(value);
                  if (error) setError(null);
                }}
                placeholder="Enter username"
                autoComplete="username"
                icon="user"
                autoFocus
                invalid={Boolean(error)}
                maxLength={64}
              />

              <CredentialField
                id="admin-password"
                label="Password"
                value={password}
                onChange={(value) => {
                  setPassword(value);
                  if (error) setError(null);
                }}
                placeholder="Enter password"
                autoComplete="current-password"
                type={showPassword ? "text" : "password"}
                icon="lock"
                invalid={Boolean(error)}
                maxLength={256}
                onKeyState={setCapsLock}
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="grid h-11 w-11 place-items-center rounded-control text-ink/60 transition-colors hover:bg-well hover:text-ink"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                  >
                    <Icon name={showPassword ? "eye-off" : "eye"} size={18} />
                  </button>
                }
              />
            </div>

            <div className="min-h-6 py-3" aria-live="polite">
              {capsLock && !error && (
                <p className="flex items-center gap-1.5 text-[13px] font-medium text-warning">
                  <Icon name="alert" size={15} />
                  Caps Lock is on
                </p>
              )}
              {error && (
                <div
                  className="flex items-start gap-2.5 rounded-control bg-danger-soft px-3.5 py-3 text-[13px] leading-relaxed text-danger"
                  role="alert"
                >
                  <Icon name="alert" size={16} className="mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <Button
              type="submit"
              fullWidth
              size="lg"
              loading={busy}
              disabled={!canSubmit}
            >
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="mt-5 text-balance text-center text-xs leading-relaxed text-ink/60">
            <Icon name="shield" size={14} className="mr-1.5 inline-block align-[-2px]" />
            Sign-ins and admin actions are recorded for security.
          </p>
        </div>

        <div className="mt-4 flex justify-center">
          <a
            href={MARKETING_ORIGIN}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-ink/65 hover:bg-well hover:text-ink"
          >
            <Icon name="arrow-left" size={16} />
            Main site
          </a>
        </div>
      </main>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<AdminAuthSkeleton />}>
      <AdminLoginForm />
    </Suspense>
  );
}

function CredentialField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  type = "text",
  icon,
  trailing,
  autoFocus,
  invalid,
  maxLength,
  onKeyState,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  type?: "text" | "password";
  icon: IconName;
  trailing?: React.ReactNode;
  autoFocus?: boolean;
  invalid?: boolean;
  maxLength: number;
  onKeyState?: (capsLock: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-ink/45">
          <Icon name={icon} size={18} />
        </span>
        <input
          id={id}
          name={id}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => onKeyState?.(event.getModifierState("CapsLock"))}
          onKeyUp={(event) => onKeyState?.(event.getModifierState("CapsLock"))}
          onBlur={() => onKeyState?.(false)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={autoFocus}
          aria-invalid={invalid}
          required
          maxLength={maxLength}
          className={cn(
            "h-12 w-full rounded-control pl-11 text-base placeholder:text-ink/40",
            FIELD_CONTROL_CLASS,
            trailing ? "pr-13" : "pr-3.5",
            invalid && FIELD_ERROR_CLASS
          )}
        />
        {trailing && (
          <span className="absolute inset-y-0 right-0.5 flex items-center">{trailing}</span>
        )}
      </div>
    </div>
  );
}
