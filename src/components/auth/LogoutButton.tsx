"use client";

import { Button } from "@/components/ui/Button";
import { usePendingAction } from "@/hooks/usePendingAction";
import { performClientLogout } from "@/lib/auth/client-logout";
import { resolveAuthDestination } from "@/lib/domains";

export function LogoutButton() {
  const { pending, run } = usePendingAction<"logout">();

  return (
    <Button
      variant="ghost"
      fullWidth
      loading={pending}
      onClick={() =>
        void run("logout", () =>
          performClientLogout(
            "/api/auth/logout",
            resolveAuthDestination("/login")
          )
        )
      }
    >
      {pending ? "Signing out…" : "Log out"}
    </Button>
  );
}
