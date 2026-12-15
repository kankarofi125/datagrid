"use client";

import { Button } from "@/components/ui/Button";
import { usePendingAction } from "@/hooks/usePendingAction";
import { performClientLogout } from "@/lib/auth/client-logout";

export function LogoutButton() {
  const { pending, run } = usePendingAction<"logout">();

  return (
    <Button
      variant="ghost"
      fullWidth
      loading={pending}
      onClick={() =>
        void run("logout", () =>
          performClientLogout("/api/auth/logout", "/login")
        )
      }
    >
      {pending ? "Signing out…" : "Log out"}
    </Button>
  );
}
