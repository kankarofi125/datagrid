"use client";

import { Button } from "@/components/ui/Button";
import { usePendingAction } from "@/hooks/usePendingAction";
import { clearClientCaches } from "@/lib/client-cache";

export function LogoutButton() {
  const { pending, run } = usePendingAction<"logout">();

  return (
    <Button
      variant="ghost"
      fullWidth
      loading={pending}
      onClick={() =>
        void run("logout", async () => {
          await fetch("/api/auth/logout", {
            method: "POST",
            credentials: "same-origin",
          });
          await clearClientCaches();
          window.location.replace("/login");
        })
      }
    >
      {pending ? "Signing out…" : "Log out"}
    </Button>
  );
}
