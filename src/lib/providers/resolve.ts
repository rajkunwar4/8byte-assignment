/**
 * Turns the spreadsheet's exchange codes into symbols the data sources accept.
 *
 * The awkward part of the integration. The "NSE/BSE" column mixes two
 * identifier systems (6 NSE tickers, 20 BSE scrip codes) and the sources
 * disagree: Google takes either form, Yahoo needs the alphabetic one, and
 * appending .BO to a numeric code mostly returns "No data found, symbol may be
 * delisted". Some codes have also gone stale through corporate actions.
 *
 * Resolution runs in order of confidence: a recorded rename, then NSE codes as
 * .NS, then the verified BSE lookup, then a Yahoo search by company name. The
 * last step means a holding added to the spreadsheet later still works without
 * anyone editing the lookup table first.
 */

import {
  BSE_CODE_TO_YAHOO_SYMBOL,
  RENAMED_SECURITIES,
} from "@/lib/data/symbol-map";
import { fetchAsBrowser } from "@/lib/providers/http";
import type { Holding } from "@/lib/types";

/** Symbols never change, so these are memoised for the process lifetime. */
const resolvedYahooSymbols = new Map<string, string | null>();

interface YahooSearchResponse {
  quotes?: Array<{ symbol?: string }>;
}

/**
 * Builds the Google path segment, e.g. HDFCBANK:NSE or 500400:BOM. No lookup
 * needed; the only quirk is the BOM suffix for BSE.
 */
export function toGoogleFinanceCode(holding: Holding): string {
  const renamed = RENAMED_SECURITIES[holding.exchangeCode];
  if (renamed) {
    return renamed.google;
  }
  return `${holding.exchangeCode}:${holding.exchange === "NSE" ? "NSE" : "BOM"}`;
}

/**
 * Resolves a Yahoo symbol for every holding, keyed by holding id. Never throws:
 * an unresolvable holding maps to null and renders with its price cell
 * unavailable, leaving the other rows working.
 */
export async function resolveSymbols(
  holdings: Holding[],
): Promise<Map<string, string | null>> {
  const resolved = new Map<string, string | null>();

  for (const holding of holdings) {
    resolved.set(holding.id, await resolveOne(holding));
  }

  return resolved;
}

/** Resolves one holding, using the memo when possible. */
async function resolveOne(holding: Holding): Promise<string | null> {
  const cached = resolvedYahooSymbols.get(holding.exchangeCode);
  if (cached !== undefined) {
    return cached;
  }

  const symbol = await resolveUncached(holding);
  resolvedYahooSymbols.set(holding.exchangeCode, symbol);

  if (symbol === null) {
    console.error(
      `[resolve] no Yahoo symbol for ${holding.name} (${holding.exchangeCode})`,
    );
  }
  return symbol;
}

/** Runs the resolution chain for a holding not yet in the memo. */
async function resolveUncached(holding: Holding): Promise<string | null> {
  // 1. A code we already know has gone stale through a rename.
  const renamed = RENAMED_SECURITIES[holding.exchangeCode];
  if (renamed) {
    return renamed.yahoo;
  }

  // 2. NSE codes are already the ticker Yahoo wants.
  if (holding.exchange === "NSE") {
    return `${holding.exchangeCode}.NS`;
  }

  // 3. Verified lookup for the BSE scrip codes in this portfolio.
  const mapped = BSE_CODE_TO_YAHOO_SYMBOL[holding.exchangeCode];
  if (mapped) {
    return mapped;
  }

  // 4. Unknown code: search by company name.
  return searchYahooByName(holding.name);
}

/**
 * Last resort: search by company name. Prefers the NSE listing, which is the
 * more liquid of the two exchanges and quotes more reliably on Yahoo.
 */
async function searchYahooByName(companyName: string): Promise<string | null> {
  try {
    const url =
      `https://query2.finance.yahoo.com/v1/finance/search?q=` +
      `${encodeURIComponent(companyName)}&quotesCount=10&newsCount=0`;
    const parsed = JSON.parse(await fetchAsBrowser(url)) as YahooSearchResponse;
    const symbols = (parsed.quotes ?? [])
      .map((quote) => quote.symbol)
      .filter((symbol): symbol is string => Boolean(symbol));

    return (
      symbols.find((symbol) => symbol.endsWith(".NS")) ??
      symbols.find((symbol) => symbol.endsWith(".BO")) ??
      null
    );
  } catch (error) {
    console.error(`[resolve] search failed for "${companyName}":`, error);
    return null;
  }
}
