/**
 * Bounded In-Memory LRU Cache + Idempotency & Compiled-Reply Guard for Genuis Copilot.
 * Owner-scoped ETag invalidation prevents cross-tenant cache thrashing, while
 * compiled semantic reply caching cuts repeat CPU & response time below 1ms.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class BoundedLruCache<T> {
  private map = new Map<string, CacheEntry<T>>();
  public hits = 0;
  public misses = 0;

  constructor(
    private readonly maxEntries: number,
    private readonly defaultTtlMs: number
  ) {}

  get(key: string): T | undefined {
    const entry = this.map.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      this.misses += 1;
      return undefined;
    }
    // Promote to most-recently-used
    this.map.delete(key);
    this.map.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    if (this.map.has(key)) this.map.delete(key);
    if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) this.map.delete(oldestKey);
    }
    this.map.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  deleteByPrefix(prefix: string): void {
    for (const k of Array.from(this.map.keys())) {
      if (k.startsWith(prefix)) this.map.delete(k);
    }
  }

  deleteBySubstring(sub: string): void {
    for (const k of Array.from(this.map.keys())) {
      if (k.includes(sub)) this.map.delete(k);
    }
  }

  clear(): void {
    this.map.clear();
  }

  size(): number {
    return this.map.size;
  }

  hitRatePct(): number {
    const total = this.hits + this.misses;
    return total > 0 ? Math.round((this.hits / total) * 100) : 0;
  }
}

export const copilotBriefingCache = new BoundedLruCache<unknown>(80, 5 * 60 * 1000); // 5 min
export const copilotSnapshotCache = new BoundedLruCache<unknown>(120, 45 * 1000); // 45s
export const copilotReplyCache = new BoundedLruCache<unknown>(250, 60 * 1000); // 60s deterministic read-only replies
export const copilotStateEtagCache = new BoundedLruCache<string>(200, 10 * 60 * 1000); // 10 min
export const copilotSessionEtagCache = new BoundedLruCache<string>(240, 10 * 60 * 1000); // 10 min
export const copilotIdempotencyCache = new BoundedLruCache<unknown>(400, 5 * 60 * 1000); // 5 min

const copilotStorageCounters = {
  splitStorageMode: 'ndjson_local',
  ndjsonAppends: 0,
  ndjsonCompactions: 0,
  supabaseOwnerRowsSynced: 0,
  bytesSavedEstimate: 0,
};

export function recordCopilotStorageMetric(patch: {
  splitStorageMode?: string;
  ndjsonAppendsDelta?: number;
  ndjsonCompactionsDelta?: number;
  supabaseOwnerRowsSyncedDelta?: number;
  bytesSavedDelta?: number;
}) {
  if (patch.splitStorageMode) copilotStorageCounters.splitStorageMode = patch.splitStorageMode;
  if (patch.ndjsonAppendsDelta) copilotStorageCounters.ndjsonAppends += patch.ndjsonAppendsDelta;
  if (patch.ndjsonCompactionsDelta) copilotStorageCounters.ndjsonCompactions += patch.ndjsonCompactionsDelta;
  if (patch.supabaseOwnerRowsSyncedDelta) {
    copilotStorageCounters.supabaseOwnerRowsSynced += patch.supabaseOwnerRowsSyncedDelta;
  }
  if (patch.bytesSavedDelta) copilotStorageCounters.bytesSavedEstimate += Math.max(0, patch.bytesSavedDelta);
}

function normalizeOwner(ownerKey: string): string {
  return String(ownerKey || '').trim().toLowerCase();
}

export function getOwnerStateEtag(ownerKey: string, mode: 'full' | 'lite' = 'full'): string | undefined {
  return copilotStateEtagCache.get(`etag:${normalizeOwner(ownerKey)}:${mode}`);
}

export function setOwnerStateEtag(ownerKey: string, etag: string, mode: 'full' | 'lite' = 'full'): void {
  copilotStateEtagCache.set(`etag:${normalizeOwner(ownerKey)}:${mode}`, etag);
}

export function getSessionDeltaEtag(ownerKey: string, sessionId: string, since = ''): string | undefined {
  return copilotSessionEtagCache.get(`ses:${normalizeOwner(ownerKey)}:${sessionId}:${since}`);
}

export function setSessionDeltaEtag(ownerKey: string, sessionId: string, since: string, etag: string): void {
  copilotSessionEtagCache.set(`ses:${normalizeOwner(ownerKey)}:${sessionId}:${since}`, etag);
}

type CopilotSseCallback = (payload: { kind: string; siteId?: string; ts: number }) => void;
const sseSubscribersByOwner = new Map<string, Set<CopilotSseCallback>>();

export function subscribeCopilotEvents(ownerKey: string, cb: CopilotSseCallback): () => void {
  const key = normalizeOwner(ownerKey);
  if (!key) return () => {};
  let set = sseSubscribersByOwner.get(key);
  if (!set) {
    set = new Set();
    sseSubscribersByOwner.set(key, set);
  }
  set.add(cb);
  return () => {
    const cur = sseSubscribersByOwner.get(key);
    if (!cur) return;
    cur.delete(cb);
    if (cur.size === 0) sseSubscribersByOwner.delete(key);
  };
}

export function emitCopilotEvent(ownerKey: string, kind: string, siteId?: string): void {
  const key = normalizeOwner(ownerKey);
  const subs = sseSubscribersByOwner.get(key);
  if (!subs || subs.size === 0) return;
  const payload = { kind, siteId, ts: Date.now() };
  for (const cb of subs) {
    try {
      cb(payload);
    } catch {
      // ignore broken SSE sink
    }
  }
}

export function invalidateCopilotSiteCache(siteId?: string, affectedOwnerKeys?: string[]): void {
  if (siteId) {
    copilotSnapshotCache.deleteBySubstring(`:site:${siteId}:`);
    copilotSnapshotCache.deleteByPrefix(`site:${siteId}:`);
    copilotBriefingCache.deleteBySubstring(`:site:${siteId}:`);
    copilotReplyCache.deleteBySubstring(`:site:${siteId}:`);
    if (Array.isArray(affectedOwnerKeys) && affectedOwnerKeys.length > 0) {
      for (const o of affectedOwnerKeys) {
        const key = normalizeOwner(o);
        copilotStateEtagCache.deleteByPrefix(`etag:${key}:`);
        emitCopilotEvent(key, 'site_updated', siteId);
      }
    }
  } else {
    copilotSnapshotCache.clear();
    copilotBriefingCache.clear();
    copilotReplyCache.clear();
    copilotStateEtagCache.clear();
    for (const key of sseSubscribersByOwner.keys()) {
      emitCopilotEvent(key, 'global_invalidate');
    }
  }
}

export function invalidateCopilotOwnerCache(ownerKey: string): void {
  const key = normalizeOwner(ownerKey);
  copilotBriefingCache.deleteByPrefix(`owner:${key}:`);
  copilotReplyCache.deleteByPrefix(`owner:${key}:`);
  copilotStateEtagCache.deleteByPrefix(`etag:${key}:`);
  copilotSessionEtagCache.deleteByPrefix(`ses:${key}:`);
  emitCopilotEvent(key, 'owner_updated');
}

export function getCopilotCacheMetrics(extra?: {
  totalSessions?: number;
  uniqueOwners?: number;
  maxSessionsPerUser?: number;
  retentionDays?: number;
}) {
  const totalHits =
    copilotBriefingCache.hits +
    copilotSnapshotCache.hits +
    copilotReplyCache.hits +
    copilotStateEtagCache.hits +
    copilotSessionEtagCache.hits;
  const totalMisses =
    copilotBriefingCache.misses +
    copilotSnapshotCache.misses +
    copilotReplyCache.misses +
    copilotStateEtagCache.misses +
    copilotSessionEtagCache.misses;
  const totalReq = totalHits + totalMisses;
  return {
    briefingsCached: copilotBriefingCache.size(),
    briefingsHitRatePct: copilotBriefingCache.hitRatePct(),
    snapshotsCached: copilotSnapshotCache.size(),
    snapshotsHitRatePct: copilotSnapshotCache.hitRatePct(),
    repliesCached: copilotReplyCache.size(),
    repliesHitRatePct: copilotReplyCache.hitRatePct(),
    etagsCached: copilotStateEtagCache.size() + copilotSessionEtagCache.size(),
    etagsHitRatePct: copilotStateEtagCache.hitRatePct(),
    idempotencyCached: copilotIdempotencyCache.size(),
    totalHits,
    totalMisses,
    hitRatePct: totalReq > 0 ? Math.round((totalHits / totalReq) * 100) : 0,
    totalSessions: extra?.totalSessions ?? 0,
    uniqueOwners: extra?.uniqueOwners ?? 0,
    maxSessionsPerUser: extra?.maxSessionsPerUser ?? 10,
    retentionDays: extra?.retentionDays ?? 30,
    splitStorageMode: copilotStorageCounters.splitStorageMode,
    ndjsonAppends: copilotStorageCounters.ndjsonAppends,
    ndjsonCompactions: copilotStorageCounters.ndjsonCompactions,
    supabaseOwnerRowsSynced: copilotStorageCounters.supabaseOwnerRowsSynced,
    bytesSavedEstimate: copilotStorageCounters.bytesSavedEstimate,
  };
}
