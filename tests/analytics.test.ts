/**
 * Tests for the portfolio analytics.
 *
 * These cover the judgement calls encoded in the module: that medals rank by
 * return rather than position size, that a stock with no price is excluded
 * rather than ranked last, and that the 52-week position stays inside its
 * range even when the live price has overshot the reported extremes.
 */

import { describe, expect, it } from "vitest";
import {
  analyseConcentration,
  diversificationScore,
  fiftyTwoWeekPosition,
  rankTopPerformers,
} from "@/lib/analytics";
import { makeHolding, makeSector } from "./fixtures";

describe("rankTopPerformers", () => {
  it("ranks by return percentage, not absolute rupees", () => {
    // A big position with a small percentage gain must not outrank a small
    // position that has doubled — otherwise the medal just marks position size.
    const bigPositionSmallGain = makeHolding({
      id: "big",
      purchasePrice: 1000,
      quantity: 100,
      currentPrice: 1100, // +10%, but +₹10,000
    });
    const smallPositionBigGain = makeHolding({
      id: "small",
      purchasePrice: 10,
      quantity: 10,
      currentPrice: 30, // +200%, but only +₹200
    });

    const medals = rankTopPerformers([bigPositionSmallGain, smallPositionBigGain]);

    expect(medals.get("small")).toBe(1);
    expect(medals.get("big")).toBe(2);
  });

  it("awards at most three medals", () => {
    const holdings = [200, 180, 160, 140].map((price, index) =>
      makeHolding({ id: `h${index}`, purchasePrice: 100, currentPrice: price }),
    );

    const medals = rankTopPerformers(holdings);

    expect(medals.size).toBe(3);
    expect(medals.has("h3")).toBe(false);
  });

  it("excludes holdings with no price rather than ranking them", () => {
    const priced = makeHolding({ id: "priced", currentPrice: 200 });
    const unpriced = makeHolding({ id: "unpriced", currentPrice: null });

    const medals = rankTopPerformers([priced, unpriced]);

    expect(medals.has("unpriced")).toBe(false);
    expect(medals.get("priced")).toBe(1);
  });

  it("awards nothing when no holding is up", () => {
    const losers = [makeHolding({ id: "a", currentPrice: 50 })];
    expect(rankTopPerformers(losers).size).toBe(0);
  });
});

describe("fiftyTwoWeekPosition", () => {
  it("places a price within its range as a fraction", () => {
    const holding = makeHolding({
      currentPrice: 150,
      fiftyTwoWeekLow: 100,
      fiftyTwoWeekHigh: 200,
    });
    expect(fiftyTwoWeekPosition(holding)).toBeCloseTo(0.5);
  });

  it("clamps when the live price has overshot the reported extremes", () => {
    // Yahoo's 52-week high lags intraday moves, so this happens in practice.
    const aboveHigh = makeHolding({
      currentPrice: 250,
      fiftyTwoWeekLow: 100,
      fiftyTwoWeekHigh: 200,
    });
    const belowLow = makeHolding({
      currentPrice: 50,
      fiftyTwoWeekLow: 100,
      fiftyTwoWeekHigh: 200,
    });

    expect(fiftyTwoWeekPosition(aboveHigh)).toBe(1);
    expect(fiftyTwoWeekPosition(belowLow)).toBe(0);
  });

  it("returns null when the range or price is unknown", () => {
    expect(
      fiftyTwoWeekPosition(makeHolding({ currentPrice: null })),
    ).toBeNull();
    expect(
      fiftyTwoWeekPosition(makeHolding({ fiftyTwoWeekHigh: null })),
    ).toBeNull();
  });

  it("returns null for a degenerate range instead of dividing by zero", () => {
    const flat = makeHolding({
      currentPrice: 100,
      fiftyTwoWeekLow: 100,
      fiftyTwoWeekHigh: 100,
    });
    expect(fiftyTwoWeekPosition(flat)).toBeNull();
  });
});

describe("diversificationScore", () => {
  it("scores a single holding at zero", () => {
    expect(diversificationScore([1])).toBe(0);
  });

  it("scores evenly weighted holdings at one", () => {
    expect(diversificationScore([0.25, 0.25, 0.25, 0.25])).toBeCloseTo(1);
  });

  it("scores a lopsided portfolio below an even one", () => {
    const lopsided = diversificationScore([0.9, 0.04, 0.03, 0.03]);
    const even = diversificationScore([0.25, 0.25, 0.25, 0.25]);

    expect(lopsided).toBeLessThan(even);
    expect(lopsided).toBeGreaterThanOrEqual(0);
  });
});

describe("analyseConcentration", () => {
  it("identifies the largest position and sector", () => {
    const big = makeHolding({ id: "big", name: "Big Co", purchasePrice: 800, quantity: 1 });
    const small = makeHolding({ id: "small", name: "Small Co", purchasePrice: 200, quantity: 1 });
    const sectors = [
      makeSector("Technology", [big]),
      makeSector("Power", [small]),
    ];

    const report = analyseConcentration([big, small], sectors, 1000);

    expect(report.largestPosition?.name).toBe("Big Co");
    expect(report.largestPosition?.share).toBeCloseTo(0.8);
    expect(report.largestSector?.name).toBe("Technology");
  });

  it("flags a position and a sector past their thresholds", () => {
    const big = makeHolding({ id: "big", name: "Big Co", purchasePrice: 800, quantity: 1 });
    const small = makeHolding({ id: "small", purchasePrice: 200, quantity: 1 });
    const sectors = [
      makeSector("Technology", [big]),
      makeSector("Power", [small]),
    ];

    const report = analyseConcentration([big, small], sectors, 1000);

    expect(report.flags).toHaveLength(2);
    expect(report.flags.every((f) => f.severity === "warning")).toBe(true);
  });

  it("raises no flags for a well-spread portfolio", () => {
    // Four sectors of 25% each: every position is 5% and every sector is under
    // the 35% ceiling. Two sectors would be 50% apiece and legitimately flag.
    const holdings = Array.from({ length: 20 }, (_, index) =>
      makeHolding({ id: `h${index}`, purchasePrice: 50, quantity: 1 }),
    );
    const sectors = [
      makeSector("Technology", holdings.slice(0, 5)),
      makeSector("Power", holdings.slice(5, 10)),
      makeSector("Consumer", holdings.slice(10, 15)),
      makeSector("Financials", holdings.slice(15)),
    ];

    expect(analyseConcentration(holdings, sectors, 1000).flags).toHaveLength(0);
  });

  it("handles an empty portfolio without dividing by zero", () => {
    const report = analyseConcentration([], [], 0);

    expect(report.largestPosition).toBeNull();
    expect(report.diversification).toBe(0);
  });
});
