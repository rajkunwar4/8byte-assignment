/**
 * GET /api/portfolio: the full portfolio with live prices and fundamentals.
 *
 * All scraping happens server-side: it keeps the upstream calls off the
 * client's network, avoids CORS, and lets every visitor share one cache.
 */

import { buildPortfolio } from "@/lib/build-portfolio";

/** Prices are live data and must never come from a build-time prerender. */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await buildPortfolio());
  } catch (error) {
    // Individual stock failures never reach here; they degrade to
    // stale/unavailable inside the payload.
    console.error("[api/portfolio] failed to build portfolio:", error);
    return Response.json(
      { error: "Failed to load portfolio data. Please try again." },
      { status: 500 },
    );
  }
}
