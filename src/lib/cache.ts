/**
 * In-memory TTL cache shared by both data providers.
 *
 * This is what makes the app viable rather than an optimisation. A Google
 * Finance page is ~1.1MB, so an uncached sweep of 26 holdings pulls ~28MB and
 * invites rate limiting. Two TTLs are the whole policy: 15s for prices,
 * matching the refresh interval, and 12h for fundamentals, which only move
 * when a company reports.
 *
 * A plain Map rather than Redis: the data is small, disposable and regenerates
 * in seconds, so process memory is the right store.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

/**
 * Fetches currently in flight. Without this, a cold cache plus 26 holdings (or
 * several browser tabs) fires duplicate upstream requests for the same symbol.
 */
const inFlight = new Map<string, Promise<unknown>>();

/**
 * Returns the cached value, or fetches and caches a fresh one. Concurrent
 * callers for the same key share one fetch.
 *
 * A rejected fetch caches nothing and propagates to every caller, so the next
 * attempt retries instead of serving a poisoned entry.
 */
export async function getOrFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
): Promise<T> {
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value as T;
  }

  const running = inFlight.get(key);
  if (running) {
    return running as Promise<T>;
  }

  const request = fetcher()
    .then((value) => {
      cache.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, request);
  return request;
}

/**
 * Reads a value even if expired. Used when a refresh fails: a slightly old
 * price marked "stale" beats showing nothing.
 */
export function getStale<T>(key: string): T | undefined {
  return cache.get(key)?.value as T | undefined;
}

/** Lets tests start from a known state. */
export function clearCache(): void {
  cache.clear();
  inFlight.clear();
}
