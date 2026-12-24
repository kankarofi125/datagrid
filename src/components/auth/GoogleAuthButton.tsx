"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

type Props = {
  href: string;
  label?: string;
  className?: string;
};

/** Shared “Continue with Google” control for login + signup. */
export function GoogleAuthButton({
  href,
  label = "Continue with Google",
  className,
}: Props) {
  /** Google's page is on its way. */
  const [leaving, setLeaving] = useState(false);

  // The page can come back as it was left: with Back, or when Google opened over an installed app.
  useEffect(() => {
    const back = () => {
      if (!document.hidden) setLeaving(false);
    };
    window.addEventListener("pageshow", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.removeEventListener("pageshow", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);

  function handleClick(e: MouseEvent) {
    // With a key held it opens beside this page, which stays.
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey) setLeaving(true);
  }

  return (
    <a
      href={href}
      onClick={handleClick}
      aria-busy={leaving || undefined}
      className={cn(
        "pressable flex min-h-12 w-full items-center justify-center gap-3 rounded-control border border-line-strong bg-card px-4 text-[15px] font-semibold text-ink",
        "transition-colors hover:border-forest/40 hover:bg-well",
        className
      )}
      data-haptic="navigation"
    >
      {leaving ? <Spinner className="h-[19px] w-[19px]" /> : <GoogleIcon />}
      {leaving ? "Opening Google" : label}
    </a>
  );
}

export function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" aria-hidden>
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.38a4.6 4.6 0 0 1-2 3.02v2.53h3.24c1.9-1.75 2.98-4.33 2.98-7.39Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.98-.9 6.63-2.38l-3.25-2.53c-.9.6-2.05.96-3.38.96-2.61 0-4.82-1.76-5.61-4.13H3.04v2.61A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.39 13.92A6 6 0 0 1 6.08 12c0-.67.11-1.32.31-1.92V7.47H3.04A10 10 0 0 0 2 12c0 1.61.38 3.14 1.04 4.53l3.35-2.61Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.95c1.47 0 2.79.51 3.83 1.5l2.87-2.88A9.62 9.62 0 0 0 12 2a10 10 0 0 0-8.96 5.47l3.35 2.61C7.18 7.71 9.39 5.95 12 5.95Z"
      />
    </svg>
  );
}

export function AuthOrDivider({ label = "Or continue with" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3" aria-hidden>
      <span className="h-px flex-1 bg-line" />
      <span className="text-xs text-ink/60">
        {label}
      </span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}
