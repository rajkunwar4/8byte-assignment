/**
 * P/E ratio and latest earnings, scraped from the Google Finance quote page.
 *
 * Two things shape this. The page's CSS class names are obfuscated and rotate
 * (dO6ijd, SwQK7 at time of writing), so the parser anchors on the visible
 * label text instead and reads whatever value sits beside it. And unlike Yahoo,
 * Google accepts the spreadsheet's codes as-is, both HDFCBANK:NSE and
 * 500400:BOM, so no symbol mapping is needed here.
 *
 * Pages are ~1.1MB, hence the 12-hour cache.
 */

import { getOrFetch, getStale } from "@/lib/cache";
import { fetchAsBrowser } from "@/lib/providers/http";
import { toGoogleFinanceCode } from "@/lib/providers/resolve";
import type { Fundamentals, Holding } from "@/lib/types";

/** These change quarterly at most. */
const FUNDAMENTALS_TTL_MS = 12 * 60 * 60 * 1000;

const UNAVAILABLE_FUNDAMENTALS: Fundamentals = {
  peRatio: null,
  earningsPerShare: null,
  lastReportDate: null,
  fiscalPeriod: null,
  status: "unavailable",
};

/**
 * Each statistic renders as two adjacent divs, a label then a value. The length
 * bounds keep this from matching unrelated page furniture.
 */
const LABEL_VALUE_PATTERN =
  /<div class="[^"]{3,12}">([A-Za-z0-9/\s\-.()%]{2,28})<\/div><div class="[^"]{3,12}">([^<]{1,40})<\/div>/g;

/**
 * Extracts fundamentals from a quote page. Kept separate from the fetching so
 * it can be tested against a saved fixture with no network.
 *
 * Fields are null when the page does not report them, which is normal for
 * loss-making or thinly traded stocks rather than an error.
 */
export function parseGoogleFinanceHtml(html: string): Fundamentals {
  const labelled = new Map<string, string>();
  for (const match of html.matchAll(LABEL_VALUE_PATTERN)) {
    const label = match[1].trim();
    // Keep the first occurrence; later repeats are usually related securities.
    if (label && !labelled.has(label)) {
      labelled.set(label, match[2].trim());
    }
  }

  return {
    peRatio: parseFinancialNumber(labelled.get("P/E ratio")),
    // The spreadsheet's "Latest Earnings" column is GOOGLEFINANCE(code, "EPS"),
    // so EPS is the figure that column is asking for.
    earningsPerShare: parseFinancialNumber(labelled.get("EPS")),
    lastReportDate: labelled.get("Last report") ?? null,
    fiscalPeriod: labelled.get("Fiscal period") ?? null,
    status: "live",
  };
}

/**
 * Google formats these for humans: "₹12.07", "-₹4.60", "31.48". Note the minus
 * precedes the currency symbol on negative earnings.
 */
function parseFinancialNumber(raw: string | undefined): number | null {
  if (!raw) {
    return null;
  }
  const cleaned = raw.replace(/[₹,\s]/g, "");
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/**
 * Never throws. Falls back to the last known values marked stale, and reports
 * unavailable only when nothing has ever been fetched.
 */
export async function fetchFundamentals(
  holding: Holding,
): Promise<Fundamentals> {
  const cacheKey = `fundamentals:${holding.exchangeCode}`;

  try {
    return await getOrFetch(cacheKey, FUNDAMENTALS_TTL_MS, async () => {
      // A bare request 302s to a consent flow; fetch follows redirects to the
      // real quote page by default, which is what we want here.
      const url = `https://www.google.com/finance/quote/${toGoogleFinanceCode(holding)}`;
      return parseGoogleFinanceHtml(await fetchAsBrowser(url));
    });
  } catch (error) {
    console.error(
      `[google] fundamentals fetch failed for ${holding.name} (${holding.exchangeCode}):`,
      error,
    );

    const lastKnown = getStale<Fundamentals>(cacheKey);
    return lastKnown
      ? { ...lastKnown, status: "stale" }
      : UNAVAILABLE_FUNDAMENTALS;
  }
}
