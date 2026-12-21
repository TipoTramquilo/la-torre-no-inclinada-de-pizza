interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_SUMMARY_CACHE_TTL_MS = 15_000;
const DEFAULT_MAX_ENTRIES = 200;

/**
 * Caché en memoria acotada de TTL corto para agregados de lectura (p. ej. COUNT_SUMMARY).
 * Reversible en runtime con `SUMMARY_CACHE_TTL_MS=0`.
 */
export class ShortTtlCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  public constructor(ttlMs?: number, maxEntries = DEFAULT_MAX_ENTRIES) {
    if (ttlMs !== undefined) {
      this.ttlMs = ttlMs;
    } else {
      const parsed = Number.parseInt(process.env.SUMMARY_CACHE_TTL_MS ?? '', 10);
      this.ttlMs = Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_SUMMARY_CACHE_TTL_MS;
    }
    this.maxEntries = maxEntries;
  }

  public get(key: string): T | undefined {
    if (this.ttlMs <= 0) return undefined;
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  public set(key: string, value: T): void {
    if (this.ttlMs <= 0) return;
    if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  public clear(): void {
    this.entries.clear();
  }
}
