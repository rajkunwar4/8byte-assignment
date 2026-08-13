/**
 * Shared types passed between the server (providers, API routes) and the
 * client (table, charts).
 */

export type Exchange = "NSE" | "BSE";

/**
 * Confidence in a fetched value. Both sources are unofficial and can fail for
 * one stock while working for the other 25, so status is per-value rather than
 * per-request.
 */
export type DataStatus =
  | "live"
  /** Cached value served after a refresh failed. Real, but possibly stale. */
  | "stale"
  /** Not retrievable. Render as an em dash, never as zero. */
  | "unavailable";

/** A position, transcribed from the spreadsheet. Nothing here is fetched. */
export interface Holding {
  id: string;
  name: string;
  /** Price per share paid, in INR. */
  purchasePrice: number;
  quantity: number;
  /**
   * The code exactly as the spreadsheet records it. Not one identifier system:
   * 6 holdings use NSE tickers ("HDFCBANK"), 20 use BSE scrip codes ("532174").
   * See resolveSymbols.
   */
  exchangeCode: string;
  exchange: Exchange;
  sector: string;
}

/** Live price data from Yahoo Finance. */
export interface Quote {
  currentPrice: number | null;
  previousClose: number | null;
  /** When the exchange last reported this price. */
  asOf: string | null;
  status: DataStatus;

  // The rest arrive in the same batch response at no extra cost, and feed the
  // holding detail panel. Nullable: Yahoo omits them for thinly covered stocks.
  dayHigh: number | null;
  dayLow: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  volume: number | null;
  averageVolume3Month: number | null;
  marketCap: number | null;
}

/** Fundamentals scraped from Google Finance. */
export interface Fundamentals {
  /** Null for loss-making or thinly covered stocks. */
  peRatio: number | null;
  /**
   * EPS (TTM). The spreadsheet's "Latest Earnings" column is
   * `GOOGLEFINANCE(code, "EPS")`, so EPS is what it means.
   */
  earningsPerShare: number | null;
  /** e.g. "Jul 18, 2026". */
  lastReportDate: string | null;
  /** e.g. "Q1 2027". */
  fiscalPeriod: string | null;
  status: DataStatus;
}

/** A holding plus its fetched data and every derived figure the table shows. */
export interface EnrichedHolding extends Holding {
  quote: Quote;
  fundamentals: Fundamentals;

  /** purchasePrice × quantity. Always known, since it uses no fetched data. */
  investment: number;
  /** Share of total portfolio investment, as a fraction. */
  portfolioShare: number;
  /** Null whenever the price could not be fetched. */
  presentValue: number | null;
  gainLoss: number | null;
  gainLossPercent: number | null;
}

/** One sector's holdings plus subtotals, mirroring the spreadsheet. */
export interface SectorGroup {
  sector: string;
  holdings: EnrichedHolding[];
  totalInvestment: number;
  totalPresentValue: number;
  totalGainLoss: number;
  gainLossPercent: number;
}

export interface PortfolioTotals {
  totalInvestment: number;
  totalPresentValue: number;
  totalGainLoss: number;
  gainLossPercent: number;
}

export type MarketPhase = "open" | "pre" | "closed" | "unknown";

/**
 * How live the prices actually are. Derived from the source's own marketState
 * and exchangeDataDelayedBy rather than from hardcoded exchange hours.
 */
export interface MarketStatus {
  phase: MarketPhase;
  /** e.g. "Market open". */
  label: string;
  /** e.g. "Showing last close · 15:30 IST". */
  detail: string;
  /** Minutes the feed lags the exchange. Null if the source did not say. */
  delayedByMinutes: number | null;
  lastTradeAt: string | null;
}

/** Recent closes for one holding's sparkline. Served from its own endpoint. */
export interface Sparkline {
  /** Oldest first. Empty when unavailable. */
  points: number[];
}

/** Payload of GET /api/portfolio. */
export interface PortfolioResponse {
  sectors: SectorGroup[];
  totals: PortfolioTotals;
  updatedAt: string;
  /** Holdings with no price at all, surfaced in the footer. */
  failedQuotes: number;
  market: MarketStatus;
}

/** Payload of GET /api/sparklines, keyed by holding id. */
export interface SparklineResponse {
  series: Record<string, Sparkline>;
}
