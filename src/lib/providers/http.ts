/**
 * Shared fetch for the two unofficial data sources.
 *
 * Both serve these endpoints to browsers, not API clients, and behave
 * differently without browser-like headers.
 */

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const REQUEST_TIMEOUT_MS = 10_000;

/** Fetches a URL with browser headers and a timeout. */
export async function fetchAsBrowser(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      // Google Finance redirects to a consent flow without this.
      "User-Agent": BROWSER_USER_AGENT,
      "Accept-Language": "en-US,en;q=0.9",
      Accept: "text/html,application/xhtml+xml,application/json,*/*",
    },
    // A hung upstream would otherwise stall the whole refresh, since the API
    // route awaits every holding together.
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    // Our TTL cache in lib/cache.ts is the only caching layer we want.
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Request to ${url} failed with status ${response.status}`);
  }

  return response.text();
}
