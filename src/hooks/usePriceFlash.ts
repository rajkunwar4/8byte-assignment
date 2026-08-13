"use client";

/**
 * Detects which prices changed on the latest refresh.
 *
 * The table repaints every 15 seconds, and without a cue the user has no way to
 * tell which of 26 numbers actually moved. This returns a direction per holding
 * so the row can flash that cell briefly.
 *
 * Implemented with React's documented "adjust state when props change" pattern
 * rather than an effect. The comparison is derived from the incoming data, not
 * synchronised with an external system, so doing it during render avoids the
 * extra render pass an effect would cost on every tick.
 */

import { useState } from "react";
import type { EnrichedHolding } from "@/lib/types";

export type FlashDirection = "up" | "down";

/** Snapshot of the prices behind the current set of flashes. */
interface PriceSnapshot {
  prices: Map<string, number>;
  flashes: Map<string, FlashDirection>;
}

/** Collects the currently known price for each holding. */
function pricesOf(holdings: EnrichedHolding[]): Map<string, number> {
  const prices = new Map<string, number>();
  for (const holding of holdings) {
    if (holding.quote.currentPrice !== null) {
      prices.set(holding.id, holding.quote.currentPrice);
    }
  }
  return prices;
}

/**
 * Compares two price snapshots.
 *
 * Holdings absent from `before` are skipped: on the first load everything would
 * otherwise flash at once, which is noise rather than signal.
 */
function diffPrices(
  before: Map<string, number>,
  after: Map<string, number>,
): Map<string, FlashDirection> {
  const changed = new Map<string, FlashDirection>();
  for (const [id, price] of after) {
    const previous = before.get(id);
    if (previous !== undefined && previous !== price) {
      changed.set(id, price > previous ? "up" : "down");
    }
  }
  return changed;
}

/** Tracks price changes between refreshes. */
export function usePriceFlash(
  holdings: EnrichedHolding[],
): Map<string, FlashDirection> {
  const [snapshot, setSnapshot] = useState<PriceSnapshot>(() => ({
    prices: pricesOf(holdings),
    flashes: new Map(),
  }));

  // Identity of the holdings array we last compared against. The API returns a
  // fresh array each tick, so this is a reliable "new data arrived" signal.
  const [lastSeen, setLastSeen] = useState(holdings);

  if (lastSeen !== holdings) {
    const nextPrices = pricesOf(holdings);
    setLastSeen(holdings);
    setSnapshot((previous) => ({
      prices: nextPrices,
      flashes: diffPrices(previous.prices, nextPrices),
    }));
  }

  return snapshot.flashes;
}
