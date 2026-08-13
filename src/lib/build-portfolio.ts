/**
 * Assembles the complete portfolio: fetch, enrich, group, total.
 *
 * This is the one place that joins the data providers to the pure maths in
 * lib/portfolio.ts. Both API routes call it, so the price refresh and the SSE
 * stream can never drift apart in how they build their payloads.
 *
 * The two sources are fetched very differently, for reasons measured rather
 * than assumed:
 *
 *   - Prices: one batch request for all 26 symbols. Yahoo rate-limits
 *     per-symbol fetching into HTTP 429s within seconds (see providers/yahoo).
 *   - Fundamentals: one request per holding, because Google Finance has no
 *     batch endpoint, but cached for 12 hours, so a refresh almost never
 *     touches the network for them.
 */

import { HOLDINGS } from "@/lib/data/holdings";
import { buildMarketStatus } from "@/lib/market";
import {
  calculateTotals,
  enrichHolding,
  groupBySector,
  sumInvestment,
} from "@/lib/portfolio";
import { fetchFundamentals } from "@/lib/providers/google";
import { resolveSymbols } from "@/lib/providers/resolve";
import { fetchQuotes } from "@/lib/providers/yahoo";
import type { PortfolioResponse, Quote } from "@/lib/types";

/**
 * How many Google Finance pages to request at once.
 *
 * Their pages are ~1.1 MB each, so fetching all 26 at once would be a ~28 MB
 * burst. Six at a time keeps a cold start quick while staying a polite client;
 * warm refreshes hit the 12-hour cache and make no requests at all.
 */
const FUNDAMENTALS_BATCH_SIZE = 6;

/** Used when a holding's exchange code could not be resolved to a symbol. */
const UNRESOLVED_QUOTE: Quote = {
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
 * Builds the full portfolio payload with live prices and fundamentals.
 *
 * Never throws: the providers degrade to `stale` or `unavailable` per holding,
 * so a source outage costs individual cells rather than the whole response.
 */
export async function buildPortfolio(): Promise<PortfolioResponse> {
  // Computed from static data, so portfolio weightings stay correct even if
  // every price fetch fails.
  const totalInvestment = sumInvestment(HOLDINGS);

  const symbolsByHoldingId = await resolveSymbols(HOLDINGS);
  const symbols = [...symbolsByHoldingId.values()].filter(
    (symbol): symbol is string => symbol !== null,
  );

  // Prices in one request; fundamentals in small batches, mostly from cache.
  const [quoteBatch, fundamentalsList] = await Promise.all([
    fetchQuotes(symbols),
    mapInBatches(HOLDINGS, FUNDAMENTALS_BATCH_SIZE, fetchFundamentals),
  ]);

  const enriched = HOLDINGS.map((holding, index) => {
    const symbol = symbolsByHoldingId.get(holding.id);
    const quote =
      (symbol ? quoteBatch.quotes.get(symbol) : undefined) ?? UNRESOLVED_QUOTE;

    return enrichHolding(holding, quote, fundamentalsList[index], totalInvestment);
  });

  const sectors = groupBySector(enriched);

  return {
    sectors,
    totals: calculateTotals(sectors),
    updatedAt: new Date().toISOString(),
    failedQuotes: enriched.filter((h) => h.quote.status === "unavailable").length,
    market: buildMarketStatus(
      quoteBatch.marketState,
      quoteBatch.delayedByMinutes,
      latestTradeTime(enriched.map((h) => h.quote.asOf)),
    ),
  };
}

/**
 * Picks the most recent exchange timestamp across all holdings.
 *
 * Individual stocks stop trading at slightly different moments near the close,
 * so the newest one best represents "as of when" the portfolio is priced.
 */
function latestTradeTime(timestamps: Array<string | null>): string | null {
  const known = timestamps.filter((t): t is string => t !== null).sort();
  return known.at(-1) ?? null;
}

/** Maps over items a batch at a time instead of all at once. */
async function mapInBatches<T, R>(
  items: T[],
  batchSize: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += batchSize) {
    const batch = items.slice(start, start + batchSize);
    results.push(...(await Promise.all(batch.map(fn))));
  }
  return results;
}
