"use client";

import { useEffect, useState } from "react";
import {
  detectNetwork,
  formatPhoneDisplay,
  sanitizeNgPhoneInput,
  toLocalPhone,
} from "@/lib/phone";
import type { PriceList } from "@/lib/pricing/rules";
import { usePrices } from "@/hooks/usePrices";
import { usePurchase, type PurchaseReply } from "@/hooks/usePurchase";

export type Plan = PriceList["plans"][number];

export type Beneficiary = {
  id: string;
  label: string;
  phone: string | null;
  networkCode: string | null;
};

export type TypeFilter = "ALL" | "SME" | "CG" | "SME2" | "GIFTING";

export function useBuyData(initial?: {
  phone?: string;
  planId?: string;
  selfPhone?: string;
}) {
  const [phone, setPhoneRaw] = useState(() => sanitizeNgPhoneInput(initial?.phone || ""));
  const setPhone = (value: string) => setPhoneRaw(sanitizeNgPhoneInput(value));
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[] | null>(null);
  const [selectedId, setSelectedId] = useState(initial?.planId || "");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [ussdHint, setUssdHint] = useState<string | null>(null);
  const { prices, failed, reload } = usePrices();

  const network = detectNetwork(phone);
  const local = toLocalPhone(phone);

  const purchase = usePurchase<PurchaseReply & { ussdHint?: string | null }>({
    endpoint: "/api/vtu/data",
    onPricesMoved: reload,
    onPaid: (reply) => {
      setUssdHint(reply.ussdHint || null);
      if (!local) return;
      fetch("/api/beneficiaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: local,
          label: formatPhoneDisplay(local),
          service: "DATA",
          networkCode: network,
        }),
      }).catch(() => {});
    },
  });

  useEffect(() => {
    fetch("/api/auth/pin")
      .then((r) => r.json())
      .then((reply) => setHasPin(reply.hasPin !== false))
      .catch(() => setHasPin(true));
    fetch("/api/beneficiaries?service=DATA")
      .then((r) => r.json())
      .then((reply) => setBeneficiaries(reply.beneficiaries || []))
      .catch(() => setBeneficiaries([]));
  }, []);

  const filtered = (prices?.plans ?? []).filter(
    (p) =>
      (!network || p.networkCode === network) && (typeFilter === "ALL" || p.type === typeFilter)
  );
  // A plan that is filtered out or no longer on sale is not chosen.
  const selected = filtered.find((p) => p.id === selectedId) ?? null;
  const dataOff = Boolean(
    prices && network && !prices.networks.some((x) => x.code === network && x.data)
  );

  function openConfirm() {
    purchase.setError(null);
    if (!local) {
      purchase.setError("Enter a valid Nigerian number");
      return;
    }
    if (!selected) {
      purchase.setError("Select a plan");
      return;
    }
    if (!hasPin) {
      purchase.setError("Set a transaction PIN in Settings first");
      return;
    }
    purchase.begin(selected.price, { phone: local, planId: selected.id, networkCode: network });
  }

  return {
    selfPhone: initial?.selfPhone,
    phone,
    setPhone,
    beneficiaries: beneficiaries ?? [],
    selected,
    setSelectedId,
    typeFilter,
    setTypeFilter,
    ussdHint,
    failed,
    reload,
    loading: !prices || !purchase.ready || beneficiaries === null || hasPin === null,
    network,
    local,
    filtered,
    dataOff,
    openConfirm,
    purchase,
  };
}

export type BuyDataState = ReturnType<typeof useBuyData>;
