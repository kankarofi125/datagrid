export class CatalogCache {
    ttlMs;
    store = new Map();
    failures = new Map();
    constructor(ttlMs = 5 * 60 * 1000) {
        this.ttlMs = ttlMs;
    }
    get(providerId) {
        const entry = this.store.get(providerId);
        if (!entry)
            return null;
        if (Date.now() - entry.fetchedAt > this.ttlMs) {
            return null;
        }
        return entry.plans;
    }
    /** Return last known catalog even if past TTL (for graceful degradation on upstream outage). */
    getStale(providerId) {
        return this.store.get(providerId)?.plans ?? null;
    }
    set(providerId, plans, latencyMs = null) {
        this.store.set(providerId, { plans, fetchedAt: Date.now(), latencyMs });
        this.failures.delete(providerId);
    }
    setFailure(providerId, error, backoffMs, latencyMs = null) {
        const now = Date.now();
        this.failures.set(providerId, {
            error,
            failedAt: now,
            until: now + Math.max(0, backoffMs),
            latencyMs,
        });
    }
    clearFailure(providerId) {
        this.failures.delete(providerId);
    }
    isCoolingDown(providerId) {
        const fail = this.failures.get(providerId);
        if (!fail)
            return false;
        return Date.now() < fail.until;
    }
    getMeta(providerId) {
        const entry = this.store.get(providerId);
        const fail = this.failures.get(providerId);
        const coolingDownUntil = fail && Date.now() < fail.until ? fail.until : null;
        return {
            planCount: entry?.plans.length ?? 0,
            fetchedAt: entry?.fetchedAt ?? null,
            lastError: fail?.error ?? null,
            coolingDownUntil,
            latencyMs: fail?.latencyMs ?? entry?.latencyMs ?? null,
        };
    }
    clear(providerId) {
        if (providerId) {
            this.store.delete(providerId);
            this.failures.delete(providerId);
        }
        else {
            this.store.clear();
            this.failures.clear();
        }
    }
    /** Force-set without TTL check (tests / fixtures). */
    seed(providerId, plans) {
        this.set(providerId, plans, null);
    }
}
//# sourceMappingURL=cache.js.map