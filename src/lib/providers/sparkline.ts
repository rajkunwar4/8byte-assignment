/**
 * Short price histories for the in-table sparklines.
 *
 * Unlike prices, there is no batch endpoint for this: the multi-symbol `spark`
 * endpoint returns 429, so it is one request per holding. That is affordable
 * only because of two decisions:
 *
 *   - A 10-minute TTL. A sparkline is trend context, not a live price; it
 *     does not need 15-second freshness. At 26 symbols per 10 minutes this
 *     costs about 2.6 requests a minute on top of the 4/min for quotes.
 *   - A separate endpoint. Collecting all 26 series takes roughly 13
 *     seconds, so this must never sit in the critical path of the main
 *     portfolio payload. The table renders first and the lines arrive after.
 *
 * Measured at 26/26 successful with no rate limiting, going through
 * `yahoo-finance2`'s authenticated session.
 */

import YahooFinance from "yahoo-finance2";
import { getOrFetch, getStale } from "@/lib/cache";
import type { Sparkline } from "@/lib/types";

/** Trend context ages slowly; ten minutes keeps the request rate negligible. */
const SPARKLINE_TTL_MS = 10 * 60 * 1000;

/** Five sessions of hourly closes: enough shape to read, few enough to draw. */
const LOOKBACK_DAYS = 5;

/**
 * Cap on points per series.
 *
 * A sparkline is ~90px wide, so beyond this the extra points are sub-pixel
 * detail that only inflates the payload.
 */
const MAX_POINTS = 40;

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

/** An empty series, rendered as blank space rather than a broken chart. */
const EMPTY_SPARKLINE: Sparkline = { points: [] };

/**
 * Fetches one symbol's recent closing prices.
 *
 * Never throws: a holding without a sparkline simply shows no line, which is
 * a much better outcome than failing the whole row.
 */
export async function fetchSparkline(yahooSymbol: string): Promise<Sparkline> {
  const cacheKey = `sparkline:${yahooSymbol}`;

  try {
    return await getOrFetch(cacheKey, SPARKLINE_TTL_MS, async () => {
      const start = new Date();
      start.setDate(start.getDate() - LOOKBACK_DAYS);

      const result = await yahooFinance.chart(yahooSymbol, {
        period1: start,
        interval: "1h",
      });

      // Yahoo pads the series with null closes for hours the exchange was shut.
      const closes = (result.quotes ?? [])
        .map((bar) => bar.close)
        .filter((close): close is number => typeof close === "number");

      return { points: closes.slice(-MAX_POINTS) };
    });
  } catch (error) {
    console.error(`[sparkline] fetch failed for ${yahooSymbol}:`, error);
    return getStale<Sparkline>(cacheKey) ?? EMPTY_SPARKLINE;
  }
}
