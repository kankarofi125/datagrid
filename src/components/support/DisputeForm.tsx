"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { FieldMessage } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";

export function DisputeForm({ orderRef }: { orderRef: string }) {
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit() {
    start(async () => {
      setError(null);
      setMsg(null);
      const res = await fetch("/api/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderRef, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not open dispute");
        return;
      }
      setMsg("Dispute opened. Support will review.");
      setReason("");
    });
  }

  return (
    <form
      className="surface p-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex items-center gap-3">
        <span className="icon-tile">
          <Icon name="alert" />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-ink">Dispute this order</p>
          <p className="text-xs text-ink/60">We review every dispute on this order.</p>
        </div>
      </div>
      <div className="mt-4">
        <Input
          label="What went wrong?"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Not delivered, wrong number…"
        />
      </div>
      <Button
        type="submit"
        className="mt-3"
        variant="secondary"
        fullWidth
        disabled={pending || reason.length < 4}
      >
        Submit dispute
      </Button>
      {msg && (
        <p
          className="rise mt-3 flex items-start gap-2 rounded-control bg-success-soft px-3.5 py-3 text-[13px] font-medium text-success [--i:0]"
          role="status"
        >
          <Icon name="check-circle" size={18} />
          {msg}
        </p>
      )}
      {error && (
        <div className="rise mt-3 [--i:0]">
          <FieldMessage error={error} />
        </div>
      )}
    </form>
  );
}
