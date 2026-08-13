/**
 * Current market price (CMP) from Yahoo Finance.
 *
 * Yahoo has no public official API, so this uses the same endpoints its website
 * calls, via `yahoo-finance2`. Two measured findings drove that choice:
 *
 *   1. Yahoo rate-limits hard. Requesting the 26 holdings one at a time
 *      returned HTTP 429 for 25 of them, and once tripped the block persists
 *      for minutes: even single requests keep failing. At a 15-second refresh,
 *      per-symbol fetching would mean ~104 requests a minute, which this API
 *      will simply never allow.
 *   2. The batch quote endpoint fixes that, but it now requires a session
 *      cookie plus a "crumb" token (unauthenticated calls to `v7/finance/quote`
 *      and `v10/finance/quoteSummary` return 401). `yahoo-finance2` performs
 *      that handshake for us.
 *
 * So the whole portfolio is fetched in one request per refresh: 4 requests
 * a minute instead of 104, and that single response also carries the 52-week
 * range, volume and market-state fields used by the detail panel and the market
 * status indicator, at no extra cost.
 */

import YahooFinance from "yahoo-finance2";
import { getOrFetch, getStale } from "@/lib/cache";
import type { Quote } from "@/lib/types";

/** Matches the dashboard's refresh interval: see lib/cache.ts. */
const QUOTE_TTL_MS = 15_000;

/**
 * One client for the process, so the cookie/crumb handshake happens once
 * rather than on every refresh.
 *
 * `yahooSurvey` is a console notice asking library users to fill in a survey;
 * it is noise in server logs.
 */
const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

/** A quote for a symbol Yahoo did not return. */
const UNAVAILABLE_QUOTE: Quote = {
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
};

/**
 * The prices plus the exchange metadata that arrived alongside them.
 *
 * Market state is a property of the exchange rather than of any one stock, so
 * it is lifted out of the per-symbol map.
 */
export interface QuoteBatch {
  quotes: Map<string, Quote>;
  /** Yahoo's raw `marketState`, e.g. "REGULAR" or "POSTPOST". */
  marketState: string | null;
  /** Yahoo's `exchangeDataDelayedBy`, in minutes. NSE reports 15. */
  delayedByMinutes: number | null;
}

/**
 * Fetches current prices for every symbol in one batch request.
 *
 * Never throws. If the request fails, the last known prices are returned marked
 * `stale`; symbols that have never been fetched come back `unavailable`. A
 * symbol Yahoo simply omits from its response (a delisted ticker, say) is also
 * reported `unavailable` rather than silently dropped.
 */
export async function fetchQuotes(symbols: string[]): Promise<QuoteBatch> {
  if (symbols.length === 0) {
    return { quotes: new Map(), marketState: null, delayedByMinutes: null };
  }

  // One cache entry for the whole batch: the dashboard always asks for the same
  // set, and caching per symbol would not reduce the number of upstream calls.
  const cacheKey = `quotes:${[...symbols].sort().join(",")}`;

  try {
    return await getOrFetch(cacheKey, QUOTE_TTL_MS, async () => {
      const results = await yahooFinance.quote(symbols);
      const quotes = new Map<string, Quote>();

      for (const result of results) {
        if (!result.symbol || typeof result.regularMarketPrice !== "number") {
          continue;
        }
        quotes.set(result.symbol, {
          currentPrice: result.regularMarketPrice,
          previousClose: result.regularMarketPreviousClose ?? null,
          asOf: result.regularMarketTime
            ? new Date(result.regularMarketTime).toISOString()
            : null,
          status: "live",
          dayHigh: result.regularMarketDayHigh ?? null,
          dayLow: result.regularMarketDayLow ?? null,
          fiftyTwoWeekHigh: result.fiftyTwoWeekHigh ?? null,
          fiftyTwoWeekLow: result.fiftyTwoWeekLow ?? null,
          volume: result.regularMarketVolume ?? null,
          averageVolume3Month: result.averageDailyVolume3Month ?? null,
          marketCap: result.marketCap ?? null,
        });
      }

      // Guarantee an entry per requested symbol so callers never get undefined.
      for (const symbol of symbols) {
        if (!quotes.has(symbol)) {
          console.warn(`[yahoo] no quote returned for ${symbol}`);
          quotes.set(symbol, UNAVAILABLE_QUOTE);
        }
      }

      // Every holding trades on NSE or BSE, so the first result's exchange
      // metadata describes the whole portfolio.
      const [first] = results;
      return {
        quotes,
        marketState: first?.marketState ?? null,
        delayedByMinutes: first?.exchangeDataDelayedBy ?? null,
      };
    });
  } catch (error) {
    console.error("[yahoo] batch price fetch failed:", error);

    const lastKnown = getStale<QuoteBatch>(cacheKey);
    return {
      quotes: new Map(
        symbols.map((symbol) => {
          const previous = lastKnown?.quotes.get(symbol);
          return [
            symbol,
            previous
              ? { ...previous, status: "stale" as const }
              : UNAVAILABLE_QUOTE,
          ];
        }),
      ),
      marketState: lastKnown?.marketState ?? null,
      delayedByMinutes: lastKnown?.delayedByMinutes ?? null,
    };
  }
}
