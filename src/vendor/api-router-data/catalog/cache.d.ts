import type { ProviderId, ProviderPlan } from "../types.js";
export interface CacheProviderMeta {
    planCount: number;
    fetchedAt: number | null;
    lastError: string | null;
    coolingDownUntil: number | null;
    latencyMs: number | null;
}
export declare class CatalogCache {
    private readonly ttlMs;
    private store;
    private failures;
    constructor(ttlMs?: number);
    get(providerId: ProviderId): ProviderPlan[] | null;
    /** Return last known catalog even if past TTL (for graceful degradation on upstream outage). */
    getStale(providerId: ProviderId): ProviderPlan[] | null;
    set(providerId: ProviderId, plans: ProviderPlan[], latencyMs?: number | null): void;
    setFailure(providerId: ProviderId, error: string, backoffMs: number, latencyMs?: number | null): void;
    clearFailure(providerId: ProviderId): void;
    isCoolingDown(providerId: ProviderId): boolean;
    getMeta(providerId: ProviderId): CacheProviderMeta;
    clear(providerId?: ProviderId): void;
    /** Force-set without TTL check (tests / fixtures). */
    seed(providerId: ProviderId, plans: ProviderPlan[]): void;
}
//# sourceMappingURL=cache.d.ts.map