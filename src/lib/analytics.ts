/**
 * Derived portfolio figures: the performance medals, each holding's position in
 * its 52-week range, and the concentration analysis behind the sector strip.
 *
 * Everything here is computed from data the batch quote call already returns,
 * so none of it costs an extra network request. Pure functions over plain
 * arrays, like `portfolio.ts`, so the thresholds and rankings can be tested
 * without mocking anything.
 */

import type { EnrichedHolding, SectorGroup } from "@/lib/types";

/** How many holdings receive a medal. */
const MEDAL_COUNT = 3;

/**
 * A holding is flagged as over-concentrated past this share of the portfolio.
 *
 * 15% is a common rule of thumb for a single-name position in a diversified
 * equity book: enough that a bad quarter in one company meaningfully dents
 * the whole portfolio.
 */
const POSITION_CONCENTRATION_THRESHOLD = 0.15;

/** The equivalent threshold for a whole sector. */
const SECTOR_CONCENTRATION_THRESHOLD = 0.35;

/** Rank of a top performer, 1 being the best. */
export type MedalRank = 1 | 2 | 3;

/**
 * Ranks the best-performing holdings by return percentage.
 *
 * Percentage rather than absolute rupees, deliberately: ranking by absolute
 * gain would simply surface the largest positions, which says more about
 * position sizing than about how well a stock has done.
 *
 * Holdings with no price are excluded rather than ranked last: their return is
 * unknown, not zero.
 */
export function rankTopPerformers(
  holdings: EnrichedHolding[],
): Map<string, MedalRank> {
  const ranked = holdings
    .filter((h) => h.gainLossPercent !== null && h.gainLossPercent > 0)
    .sort((a, b) => (b.gainLossPercent ?? 0) - (a.gainLossPercent ?? 0))
    .slice(0, MEDAL_COUNT);

  return new Map(
    ranked.map((holding, index) => [holding.id, (index + 1) as MedalRank]),
  );
}

/**
 * Where a price sits within its 52-week range, as a fraction from 0 to 1.
 *
 * 0 means the stock is at its 52-week low, 1 at its high. One of the quickest
 * reads available on whether something is near the top or bottom of its range.
 */
export function fiftyTwoWeekPosition(holding: EnrichedHolding): number | null {
  const { currentPrice, fiftyTwoWeekHigh, fiftyTwoWeekLow } = holding.quote;
  if (
    currentPrice === null ||
    fiftyTwoWeekHigh === null ||
    fiftyTwoWeekLow === null
  ) {
    return null;
  }

  const range = fiftyTwoWeekHigh - fiftyTwoWeekLow;
  // A zero range means the stock has not moved all year, or the data is wrong;
  // either way there is no meaningful position to report.
  if (range <= 0) {
    return null;
  }

  // Clamped because a live price can briefly exceed the reported 52-week
  // extremes before Yahoo updates them.
  return Math.min(1, Math.max(0, (currentPrice - fiftyTwoWeekLow) / range));
}

/** One flagged concentration risk. */
export interface ConcentrationFlag {
  label: string;
  share: number;
  severity: "warning" | "info";
}

export interface ConcentrationReport {
  largestPosition: { name: string; share: number } | null;
  largestSector: { name: string; share: number } | null;
  /** 0–1, where 1 is perfectly even. See {@link diversificationScore}. */
  diversification: number;
  flags: ConcentrationFlag[];
}

/**
 * Scores how evenly investment is spread across holdings.
 *
 * Uses the normalised Herfindahl–Hirschman index, the standard concentration
 * measure: sum the squared shares, then rescale so that a perfectly even
 * portfolio scores 1 and everything in a single stock scores 0.
 */
export function diversificationScore(shares: number[]): number {
  if (shares.length <= 1) {
    return 0;
  }
  const herfindahl = shares.reduce((sum, share) => sum + share * share, 0);
  const evenlySpread = 1 / shares.length;
  // Rescale so the best achievable score for this many holdings maps to 1.
  return Math.min(1, Math.max(0, (1 - herfindahl) / (1 - evenlySpread)));
}

/** Builds the concentration and diversification report. */
export function analyseConcentration(
  holdings: EnrichedHolding[],
  sectors: SectorGroup[],
  totalInvestment: number,
): ConcentrationReport {
  if (holdings.length === 0 || totalInvestment === 0) {
    return {
      largestPosition: null,
      largestSector: null,
      diversification: 0,
      flags: [],
    };
  }

  const biggest = [...holdings].sort((a, b) => b.investment - a.investment)[0];
  const biggestSector = [...sectors].sort(
    (a, b) => b.totalInvestment - a.totalInvestment,
  )[0];

  const positionShare = biggest.investment / totalInvestment;
  const sectorShare = biggestSector
    ? biggestSector.totalInvestment / totalInvestment
    : 0;

  const flags: ConcentrationFlag[] = [];
  if (positionShare > POSITION_CONCENTRATION_THRESHOLD) {
    flags.push({
      label: `${biggest.name} is a large single position`,
      share: positionShare,
      severity: "warning",
    });
  }
  if (biggestSector && sectorShare > SECTOR_CONCENTRATION_THRESHOLD) {
    flags.push({
      label: `${biggestSector.sector} dominates the portfolio`,
      share: sectorShare,
      severity: "warning",
    });
  }

  return {
    largestPosition: { name: biggest.name, share: positionShare },
    largestSector: biggestSector
      ? { name: biggestSector.sector, share: sectorShare }
      : null,
    diversification: diversificationScore(
      holdings.map((h) => h.investment / totalInvestment),
    ),
    flags,
  };
}
