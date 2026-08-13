/**
 * GET /api/sparklines: recent price history for every holding.
 *
 * Deliberately separate from `/api/portfolio`. There is no batch endpoint for
 * history, so collecting 26 series takes around 13 seconds; folding that into
 * the main payload would delay the table by the same amount. Instead the table
 * renders immediately from `/api/portfolio` and the client requests this
 * afterwards, filling the lines in once they arrive.
 *
 * Backed by a 10-minute cache, so in practice this responds instantly and only
 * does real work a few times an hour.
 */

import { HOLDINGS } from "@/lib/data/holdings";
import { resolveSymbols } from "@/lib/providers/resolve";
import { fetchSparkline } from "@/lib/providers/sparkline";
import type { Sparkline, SparklineResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Generous, because a cold fetch of all 26 series is slow by nature. Warm
 * requests return from cache in milliseconds.
 */
export const maxDuration = 60;

/** Matches the concurrency used elsewhere: quick, without bursting upstream. */
const BATCH_SIZE = 6;

/** Returns a sparkline series for each holding, keyed by holding id. */
export async function GET() {
  try {
    const symbolsByHoldingId = await resolveSymbols(HOLDINGS);
    const series: Record<string, Sparkline> = {};

    for (let start = 0; start < HOLDINGS.length; start += BATCH_SIZE) {
      const batch = HOLDINGS.slice(start, start + BATCH_SIZE);

      await Promise.all(
        batch.map(async (holding) => {
          const symbol = symbolsByHoldingId.get(holding.id);
          series[holding.id] = symbol
            ? await fetchSparkline(symbol)
            : { points: [] };
        }),
      );
    }

    return Response.json({ series } satisfies SparklineResponse);
  } catch (error) {
    console.error("[api/sparklines] failed to build series:", error);
    // An empty map is a valid response: the table simply shows no lines.
    return Response.json({ series: {} } satisfies SparklineResponse);
  }
}
