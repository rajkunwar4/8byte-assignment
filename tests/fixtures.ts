/**
 * Shared test fixtures.
 *
 * `Quote` and `PortfolioResponse` carry a lot of optional market data that most
 * tests do not care about. These factories supply sensible defaults and let a
 * test override only the fields under examination, so adding a field to the
 * type does not require editing every test that happens to build a quote.
 */

import type {
  EnrichedHolding,
  Fundamentals,
  MarketStatus,
  PortfolioResponse,
  Quote,
  SectorGroup,
} from "@/lib/types";

/**
 * Builds a live quote.
 *
 * @param overrides Fields to replace on the default quote.
 * @returns A complete `Quote`.
 */
export function makeQuote(overrides: Partial<Quote> = {}): Quote {
  return {
    currentPrice: 150,
    previousClose: 148,
    asOf: "2026-08-12T10:00:00.000Z",
    status: "live",
    dayHigh: 152,
    dayLow: 146,
    fiftyTwoWeekHigh: 200,
    fiftyTwoWeekLow: 100,
    volume: 1_000_000,
    averageVolume3Month: 900_000,
    marketCap: 5_000_000_000,
    ...overrides,
  };
}

/** A quote for a stock whose price could not be fetched at all. */
export function makeUnavailableQuote(): Quote {
  return makeQuote({
    currentPrice: null,
    previousClose: null,
    asOf: null,
    status: "unavailable",
    dayHigh: null,
    dayLow: null,
    fiftyTwoWeekHigh: null,
    fiftyTwoWeekLow: null,
    volume: null,
    averageVolume3Month: null,
    marketCap: null,
  });
}

/**
 * Builds fundamentals.
 *
 * @param overrides Fields to replace on the default fundamentals.
 * @returns A complete `Fundamentals`.
 */
export function makeFundamentals(
  overrides: Partial<Fundamentals> = {},
): Fundamentals {
  return {
    peRatio: null,
    earningsPerShare: null,
    lastReportDate: null,
    fiscalPeriod: null,
    status: "unavailable",
    ...overrides,
  };
}

/** A market status representing an open exchange. */
export function makeMarketStatus(
  overrides: Partial<MarketStatus> = {},
): MarketStatus {
  return {
    phase: "open",
    label: "Market open",
    detail: "Last trade 14:30 IST",
    delayedByMinutes: 15,
    lastTradeAt: "2026-08-12T09:00:00.000Z",
    ...overrides,
  };
}

/**
 * Builds an enriched holding with coherent derived figures.
 *
 * Investment, present value and gain/loss are computed from the inputs rather
 * than passed in, so a fixture can never describe an arithmetically impossible
 * holding — which would make a filter or ranking test pass for the wrong reason.
 *
 * @param overrides Identity and quote fields to vary.
 * @returns A complete `EnrichedHolding`.
 */
export function makeHolding(
  overrides: {
    id?: string;
    name?: string;
    sector?: string;
    exchangeCode?: string;
    purchasePrice?: number;
    quantity?: number;
    currentPrice?: number | null;
    previousClose?: number | null;
    peRatio?: number | null;
    fiftyTwoWeekLow?: number | null;
    fiftyTwoWeekHigh?: number | null;
    totalInvestment?: number;
  } = {},
): EnrichedHolding {
  const purchasePrice = overrides.purchasePrice ?? 100;
  const quantity = overrides.quantity ?? 10;
  const currentPrice =
    overrides.currentPrice === undefined ? 150 : overrides.currentPrice;

  const investment = purchasePrice * quantity;
  const presentValue = currentPrice === null ? null : currentPrice * quantity;
  const gainLoss = presentValue === null ? null : presentValue - investment;
  const totalInvestment = overrides.totalInvestment ?? investment;

  return {
    id: overrides.id ?? "test",
    name: overrides.name ?? "Test Corp",
    purchasePrice,
    quantity,
    exchangeCode: overrides.exchangeCode ?? "TEST",
    exchange: "NSE",
    sector: overrides.sector ?? "Technology",
    quote: makeQuote({
      currentPrice,
      previousClose:
        overrides.previousClose === undefined ? 148 : overrides.previousClose,
      fiftyTwoWeekLow:
        overrides.fiftyTwoWeekLow === undefined ? 100 : overrides.fiftyTwoWeekLow,
      fiftyTwoWeekHigh:
        overrides.fiftyTwoWeekHigh === undefined
          ? 200
          : overrides.fiftyTwoWeekHigh,
      status: currentPrice === null ? "unavailable" : "live",
    }),
    fundamentals: makeFundamentals({
      peRatio: overrides.peRatio ?? null,
      status: "live",
    }),
    investment,
    portfolioShare: totalInvestment === 0 ? 0 : investment / totalInvestment,
    presentValue,
    gainLoss,
    gainLossPercent: gainLoss === null ? null : gainLoss / investment,
  };
}

/**
 * Wraps holdings into a sector group with correct subtotals.
 *
 * @param sector The sector name.
 * @param holdings Its holdings.
 * @returns A complete `SectorGroup`.
 */
export function makeSector(
  sector: string,
  holdings: EnrichedHolding[],
): SectorGroup {
  const totalInvestment = holdings.reduce((sum, h) => sum + h.investment, 0);
  const totalPresentValue = holdings.reduce(
    (sum, h) => sum + (h.presentValue ?? 0),
    0,
  );
  const totalGainLoss = totalPresentValue - totalInvestment;

  return {
    sector,
    holdings,
    totalInvestment,
    totalPresentValue,
    totalGainLoss,
    gainLossPercent: totalInvestment === 0 ? 0 : totalGainLoss / totalInvestment,
  };
}

/** A minimal, empty portfolio payload. */
export function makePortfolioResponse(
  overrides: Partial<PortfolioResponse> = {},
): PortfolioResponse {
  return {
    sectors: [],
    totals: {
      totalInvestment: 0,
      totalPresentValue: 0,
      totalGainLoss: 0,
      gainLossPercent: 0,
    },
    updatedAt: "2026-08-12T00:00:00.000Z",
    failedQuotes: 0,
    market: makeMarketStatus(),
    ...overrides,
  };
}
