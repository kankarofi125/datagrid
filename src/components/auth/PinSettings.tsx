"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Pill, SettingLine } from "@/components/settings/SettingsUI";
import { PinReset } from "@/components/auth/PinReset";

export function PinSettings({ hasPin: initial }: { hasPin: boolean }) {
  const router = useRouter();
  const [hasPin, setHasPin] = useState(initial);
  const [step, setStep] = useState<"idle" | "reset" | "done">("idle");
  const [msg, setMsg] = useState<string | null>(null);

  function saved(changed: boolean) {
    setHasPin(true);
    setStep("done");
    setMsg(
      changed
        ? "PIN updated. Use it for purchases and transfers."
        : "PIN created. You’ll need it for every purchase."
    );
    router.refresh();
    window.setTimeout(() => {
      setStep("idle");
      setMsg(null);
    }, 2200);
  }

  return (
    <div className="space-y-4">
      <SettingLine
        icon="lock"
        title="Transaction PIN"
        description={
          hasPin
            ? "Needed for every purchase and transfer. To change it, we verify your phone first."
            : "Set a 4-digit PIN before your first purchase."
        }
        trailing={
          <Pill tone={hasPin ? "success" : "warning"}>{hasPin ? "Set" : "Not set"}</Pill>
        }
      />

      {step === "idle" && (
        <div className="flex flex-wrap gap-2">
          {hasPin ? (
            <Button variant="ghost" onClick={() => setStep("reset")}>
              Change or reset PIN
            </Button>
          ) : (
            <Button onClick={() => setStep("reset")}>Create PIN</Button>
          )}
        </div>
      )}

      {step === "reset" && (
        <PinReset hasPin={hasPin} onDone={saved} onCancel={() => setStep("idle")} />
      )}

      {step === "done" && msg && (
        <p className="flex items-start gap-2 rounded-control bg-success-soft px-4 py-3 text-sm font-medium text-success" role="status">
          <Icon name="check-circle" size={18} className="mt-px shrink-0" />
          {msg}
        </p>
      )}
    </div>
  );
}
