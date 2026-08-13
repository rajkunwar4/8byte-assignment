/**
 * Tests for the portfolio arithmetic.
 *
 * The most valuable assertions here check our numbers against the source
 * spreadsheet's own computed totals. If a refactor ever changes what
 * "investment" or "portfolio %" means, these fail immediately.
 */

import { describe, expect, it } from "vitest";
import { HOLDINGS } from "@/lib/data/holdings";
import {
  calculateTotals,
  enrichHolding,
  groupBySector,
  sumInvestment,
} from "@/lib/portfolio";
import {
  makeFundamentals,
  makeQuote,
  makeUnavailableQuote,
} from "./fixtures";
import type { Holding, Quote } from "@/lib/types";

/** A holding with round numbers, so expected values are obvious by inspection. */
const testHolding: Holding = {
  id: "test",
  name: "Test Corp",
  purchasePrice: 100,
  quantity: 10,
  exchangeCode: "TEST",
  exchange: "NSE",
  sector: "Technology",
};

const liveQuote = makeQuote({ currentPrice: 150, previousClose: 148 });
const unavailableQuote = makeUnavailableQuote();
const noFundamentals = makeFundamentals();

describe("enrichHolding", () => {
  it("computes investment, present value and gain from a live price", () => {
    const result = enrichHolding(testHolding, liveQuote, noFundamentals, 1000);

    expect(result.investment).toBe(1000); // 100 × 10
    expect(result.presentValue).toBe(1500); // 150 × 10
    expect(result.gainLoss).toBe(500); // 1500 − 1000
    expect(result.gainLossPercent).toBe(0.5);
    expect(result.portfolioShare).toBe(1); // the only holding
  });

  it("reports a loss as a negative number", () => {
    const result = enrichHolding(
      testHolding,
      { ...liveQuote, currentPrice: 60 },
      noFundamentals,
      1000,
    );

    expect(result.presentValue).toBe(600);
    expect(result.gainLoss).toBe(-400);
    expect(result.gainLossPercent).toBeCloseTo(-0.4);
  });

  it("leaves price-derived values null when the price is unavailable", () => {
    const result = enrichHolding(
      testHolding,
      unavailableQuote,
      noFundamentals,
      1000,
    );

    // Investment does not depend on a fetched price, so it is still known.
    expect(result.investment).toBe(1000);
    // These must stay null: a zero here would render as a 100% loss.
    expect(result.presentValue).toBeNull();
    expect(result.gainLoss).toBeNull();
    expect(result.gainLossPercent).toBeNull();
  });

  it("does not divide by zero on an empty portfolio", () => {
    const result = enrichHolding(testHolding, liveQuote, noFundamentals, 0);
    expect(result.portfolioShare).toBe(0);
  });
});

describe("sumInvestment", () => {
  it("matches the spreadsheet's grand total", () => {
    // Cell E35 in 8byte-xl.xlsx.
    expect(sumInvestment(HOLDINGS)).toBe(1_543_060);
  });

  it("covers all 26 current holdings", () => {
    expect(HOLDINGS).toHaveLength(26);
  });
});

describe("groupBySector", () => {
  /** Enriches every real holding at a fixed price, for grouping assertions. */
  const enrichAll = (price: number | null) => {
    const total = sumInvestment(HOLDINGS);
    const quote: Quote = price === null ? unavailableQuote : { ...liveQuote, currentPrice: price };
    return HOLDINGS.map((h) => enrichHolding(h, quote, noFundamentals, total));
  };

  it("produces the six spreadsheet sectors in order", () => {
    const sectors = groupBySector(enrichAll(100));

    expect(sectors.map((s) => s.sector)).toEqual([
      "Financials",
      "Technology",
      "Consumer",
      "Power",
      "Pipes",
      "Others",
    ]);
  });

  it("matches each sector subtotal from the spreadsheet", () => {
    const bySector = new Map(
      groupBySector(enrichAll(100)).map((s) => [s.sector, s.totalInvestment]),
    );

    // The SUM rows in the spreadsheet: E3, E9, E16, E20, E25, E29.
    expect(bySector.get("Financials")).toBe(328_450);
    expect(bySector.get("Technology")).toBe(337_820);
    expect(bySector.get("Consumer")).toBe(263_565);
    expect(bySector.get("Power")).toBe(158_860);
    expect(bySector.get("Pipes")).toBe(198_656);
    expect(bySector.get("Others")).toBe(255_709);
  });

  it("treats a holding with no price as contributing zero present value", () => {
    const sectors = groupBySector(enrichAll(null));

    for (const sector of sectors) {
      expect(sector.totalPresentValue).toBe(0);
      // The loss equals the whole investment, which is the honest reading when
      // no prices are available at all.
      expect(sector.totalGainLoss).toBe(-sector.totalInvestment);
    }
  });
});

describe("calculateTotals", () => {
  it("rolls sector subtotals up to the spreadsheet's grand total", () => {
    const total = sumInvestment(HOLDINGS);
    const enriched = HOLDINGS.map((h) =>
      enrichHolding(h, liveQuote, noFundamentals, total),
    );

    const totals = calculateTotals(groupBySector(enriched));

    expect(totals.totalInvestment).toBe(1_543_060);
    expect(totals.totalGainLoss).toBe(
      totals.totalPresentValue - totals.totalInvestment,
    );
  });

  it("has portfolio shares that sum to 100%", () => {
    const total = sumInvestment(HOLDINGS);
    const shares = HOLDINGS.map(
      (h) => enrichHolding(h, liveQuote, noFundamentals, total).portfolioShare,
    );

    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 10);
  });
});
