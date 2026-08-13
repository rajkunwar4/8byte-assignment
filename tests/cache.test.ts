/**
 * Tests for the TTL cache.
 *
 * This module is what keeps the app inside Yahoo's rate limits and what lets a
 * failed refresh fall back to the last known price, so its behaviour is worth
 * pinning down: cache within the TTL, refetch after it, collapse concurrent
 * callers into one request, and never cache a failure.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearCache, getOrFetch, getStale } from "@/lib/cache";

beforeEach(() => {
  clearCache();
  vi.useRealTimers();
});

describe("getOrFetch", () => {
  it("calls the fetcher once and serves the cached value afterwards", async () => {
    const fetcher = vi.fn().mockResolvedValue("price");

    expect(await getOrFetch("k", 10_000, fetcher)).toBe("price");
    expect(await getOrFetch("k", 10_000, fetcher)).toBe("price");

    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("refetches once the entry has expired", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce("first").mockResolvedValueOnce("second");

    // A zero TTL expires immediately, which is the cheapest way to test this
    // without reaching for fake timers.
    expect(await getOrFetch("k", 0, fetcher)).toBe("first");
    expect(await getOrFetch("k", 0, fetcher)).toBe("second");

    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("collapses concurrent callers into a single upstream request", async () => {
    // This is the behaviour that stops 26 holdings, or several browser tabs,
    // stampeding the same endpoint on a cold cache.
    const fetcher = vi.fn(
      () => new Promise((resolve) => setTimeout(() => resolve("shared"), 20)),
    );

    const results = await Promise.all([
      getOrFetch("k", 10_000, fetcher),
      getOrFetch("k", 10_000, fetcher),
      getOrFetch("k", 10_000, fetcher),
    ]);

    expect(results).toEqual(["shared", "shared", "shared"]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("propagates failures without caching them", async () => {
    const failing = vi.fn().mockRejectedValue(new Error("upstream 429"));

    await expect(getOrFetch("k", 10_000, failing)).rejects.toThrow("upstream 429");

    // A poisoned entry would keep the error alive for the whole TTL, so the
    // next attempt must actually retry.
    const succeeding = vi.fn().mockResolvedValue("recovered");
    expect(await getOrFetch("k", 10_000, succeeding)).toBe("recovered");
  });

  it("lets a later caller retry after an in-flight request fails", async () => {
    const failing = vi.fn().mockRejectedValue(new Error("boom"));

    const [first, second] = await Promise.allSettled([
      getOrFetch("k", 10_000, failing),
      getOrFetch("k", 10_000, failing),
    ]);

    expect(first.status).toBe("rejected");
    expect(second.status).toBe("rejected");
    // Both shared one in-flight promise rather than each hitting the network.
    expect(failing).toHaveBeenCalledTimes(1);
  });
});

describe("getStale", () => {
  it("returns an expired value so a failed refresh can fall back to it", async () => {
    await getOrFetch("k", 0, async () => "last known price");

    // Expired for getOrFetch's purposes, but still the best data we have.
    expect(getStale<string>("k")).toBe("last known price");
  });

  it("returns undefined for a key that was never fetched", () => {
    expect(getStale("never-seen")).toBeUndefined();
  });
});
