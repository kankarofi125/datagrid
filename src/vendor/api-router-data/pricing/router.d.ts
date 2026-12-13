import type { NormalizedPlanKey, ProviderId, ProviderPlan, QuoteCandidate, QuoteResult } from "../types.js";
export interface RouteSelection {
    plan: NormalizedPlanKey;
    baselinePriceNgn: number | null;
    selected: ProviderPlan | null;
    eligible: ProviderPlan[];
    candidates: QuoteCandidate[];
    error?: string;
}
/**
 * Price-aware routing:
 * 1. Exact plan match only (network + size + validity + productType).
 * 2. When Alrahuz stocks the plan: eligible if price ≤ Alrahuz baseline (and ≤ maxPriceNgn if set).
 * 3. When Alrahuz is down or lacks the SKU (unless requireBaseline is true):
 *    all matching providers within maxPriceNgn remain eligible (cheapest wins),
 *    avoiding a single-provider outage taking down checkout.
 * 4. Among eligible, cheapest; ties by Gsubz → Semz → Gladtidings → Easy Access → Peyflex → Alrahuz.
 *    DataGifting is not in the tie-break.
 * 5. If none eligible, fall back to Alrahuz if it has the plan within maxPriceNgn; else error.
 */
export declare function selectRoute(plan: NormalizedPlanKey, catalogs: Map<ProviderId, ProviderPlan[]>, options?: {
    preferProvider?: ProviderId;
    maxPriceNgn?: number;
    requireBaseline?: boolean;
}): RouteSelection;
/** Ordered failover list: selected first, then remaining eligible by same sort. */
export declare function failoverOrder(selection: RouteSelection): ProviderPlan[];
export declare function toQuoteResult(selection: RouteSelection): QuoteResult;
//# sourceMappingURL=router.d.ts.map