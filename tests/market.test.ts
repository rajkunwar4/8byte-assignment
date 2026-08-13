/**
 * Tests for the market-status derivation.
 *
 * This is the module that stops the dashboard implying live data it does not
 * have, so the important assertions are that a closed market is never reported
 * as open, and that the feed delay is surfaced rather than dropped.
 */

import { describe, expect, it } from "vitest";
import { buildMarketStatus, isTrading, toMarketPhase } from "@/lib/market";

describe("toMarketPhase", () => {
  it("treats REGULAR as open", () => {
    expect(toMarketPhase("REGULAR")).toBe("open");
  });

  it("treats every post-close state as closed", () => {
    // Indian exchanges have no real after-hours session, so POST, POSTPOST and
    // CLOSED all mean the same thing to a user: prices have stopped moving.
    expect(toMarketPhase("POST")).toBe("closed");
    expect(toMarketPhase("POSTPOST")).toBe("closed");
    expect(toMarketPhase("CLOSED")).toBe("closed");
  });

  it("treats pre-open states as pre", () => {
    expect(toMarketPhase("PRE")).toBe("pre");
    expect(toMarketPhase("PREPRE")).toBe("pre");
  });

  it("falls back to unknown rather than guessing", () => {
    // Never default to "open": claiming a closed market is live is the one
    // failure mode this module exists to prevent.
    expect(toMarketPhase(null)).toBe("unknown");
    expect(toMarketPhase("SOMETHING_NEW")).toBe("unknown");
  });
});

describe("buildMarketStatus", () => {
  // 15:15 IST on 12 August 2026, i.e. 09:45 UTC.
  const lastTrade = "2026-08-12T09:45:00.000Z";

  it("labels an open market and shows the last trade time in IST", () => {
    const status = buildMarketStatus("REGULAR", 15, lastTrade);

    expect(status.phase).toBe("open");
    expect(status.label).toBe("Market open");
    expect(status.detail).toContain("15:15");
    expect(status.detail).toContain("IST");
  });

  it("says prices are a closing snapshot when the market is shut", () => {
    const status = buildMarketStatus("POSTPOST", 15, lastTrade);

    expect(status.label).toBe("Market closed");
    expect(status.detail).toContain("last close");
    expect(status.detail).toContain("15:15");
  });

  it("carries the feed delay through from the source", () => {
    // Reported by Yahoo as `exchangeDataDelayedBy`, not assumed by us.
    expect(buildMarketStatus("REGULAR", 15, lastTrade).delayedByMinutes).toBe(15);
  });

  it("copes with a missing delay and a missing timestamp", () => {
    const status = buildMarketStatus("CLOSED", null, null);

    expect(status.delayedByMinutes).toBeNull();
    expect(status.lastTradeAt).toBeNull();
    expect(status.detail).toBe("Showing last close");
  });

  it("reports an unknown state honestly", () => {
    const status = buildMarketStatus(null, null, null);

    expect(status.phase).toBe("unknown");
    expect(status.detail).toContain("Could not determine");
  });

  it("gives the pre-open session its own label", () => {
    expect(buildMarketStatus("PRE", 15, null).label).toBe("Pre-open");
  });
});

describe("isTrading", () => {
  it("is true only while the exchange is actually trading", () => {
    const at = (state: string) => isTrading(buildMarketStatus(state, 15, null));

    expect(at("REGULAR")).toBe(true);
    expect(at("PRE")).toBe(false);
    expect(at("POSTPOST")).toBe(false);
    expect(at("CLOSED")).toBe(false);
  });
});
