"use client";

import { BuyDataCheckout, BuyDataConfirmSheet } from "@/components/buy/BuyDataCheckout";
import { CheckoutUnavailable } from "@/components/services/CheckoutLayout";
import { useBuyData } from "@/hooks/useBuyData";
import { CheckoutSkeleton } from "@/components/services/CheckoutSkeleton";

export default function DataService({
  initialPhone,
  initialPlanId,
  selfPhone,
}: {
  initialPhone?: string;
  initialPlanId?: string;
  selfPhone?: string;
}) {
  const state = useBuyData({
    phone: initialPhone,
    planId: initialPlanId,
    selfPhone,
  });
  if (state.failed) {
    return (
      <CheckoutUnavailable
        title="Prices could not load"
        text="Check your connection and try again."
        onRetry={state.reload}
      />
    );
  }
  if (state.loading) {
    return <CheckoutSkeleton />;
  }
  return (
    <>
      <BuyDataCheckout s={state} />
      <BuyDataConfirmSheet s={state} />
    </>
  );
}
