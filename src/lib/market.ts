/**
 * Turns Yahoo's raw market fields into something honest to display.
 *
 * A dashboard that repaints every 15s implies live data whether or not it has
 * any. Two fields prevent that, both from the source rather than guessed:
 * marketState says whether the exchange is trading (hardcoded NSE hours would
 * be wrong on every public holiday), and exchangeDataDelayedBy says how far
 * behind the feed runs, which for NSE is 15 minutes.
 */

import type { MarketPhase, MarketStatus } from "@/lib/types";

/** Exchanges quote in IST regardless of where the server runs. */
const EXCHANGE_TIME_ZONE = "Asia/Kolkata";

/**
 * Indian exchanges have no real after-hours session, so POST, POSTPOST and
 * CLOSED all collapse to "closed".
 */
export function toMarketPhase(marketState: string | null): MarketPhase {
  switch (marketState) {
    case "REGULAR":
      return "open";
    case "PRE":
    case "PREPRE":
      return "pre";
    case "POST":
    case "POSTPOST":
    case "CLOSED":
      return "closed";
    default:
      return "unknown";
  }
}

/** e.g. "15:30", in IST. */
function toExchangeTime(isoTimestamp: string | null): string | null {
  if (!isoTimestamp) {
    return null;
  }
  return new Date(isoTimestamp).toLocaleTimeString("en-IN", {
    timeZone: EXCHANGE_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/**
 * Builds the status shown in the header. Every holding trades on the same two
 * exchanges, so one holding's marketState is representative of all of them.
 */
export function buildMarketStatus(
  marketState: string | null,
  delayedByMinutes: number | null,
  lastTradeAt: string | null,
): MarketStatus {
  const phase = toMarketPhase(marketState);
  const clockTime = toExchangeTime(lastTradeAt);

  return {
    phase,
    label: PHASE_LABELS[phase],
    detail: buildDetail(phase, clockTime),
    delayedByMinutes,
    lastTradeAt,
  };
}

const PHASE_LABELS: Record<MarketPhase, string> = {
  open: "Market open",
  pre: "Pre-open",
  closed: "Market closed",
  unknown: "Status unknown",
};

/**
 * The line under the status label. When the market is shut this is the most
 * important thing on screen: the prices are a closing snapshot, not a feed.
 */
function buildDetail(phase: MarketPhase, clockTime: string | null): string {
  switch (phase) {
    case "open":
      return clockTime ? `Last trade ${clockTime} IST` : "Trading now";
    case "pre":
      return "Opens 09:15 IST";
    case "closed":
      return clockTime
        ? `Showing last close · ${clockTime} IST`
        : "Showing last close";
    default:
      return "Could not determine exchange status";
  }
}

/**
 * True only while the exchange is trading. Used to suppress tick animations
 * outside trading hours rather than animating frozen values.
 */
export function isTrading(status: MarketStatus): boolean {
  return status.phase === "open";
}
