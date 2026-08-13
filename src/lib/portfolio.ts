/**
 * Portfolio arithmetic: the spreadsheet's formulas, expressed as code.
 *
 * Every function here is pure: no network, no caching, no dates. That keeps the
 * money calculations trivial to read and to unit test, and it means a bug in a
 * data provider can never be mistaken for a bug in the maths.
 *
 * The formulas mirror `8byte-xl.xlsx` exactly:
 *   Investment    = Purchase Price × Qty      (spreadsheet: C×D)
 *   Present Value = CMP × Qty                 (spreadsheet: H×D)
 *   Gain/Loss     = Present Value − Investment (spreadsheet: I−E)
 *   Portfolio %   = Investment ÷ Total         (spreadsheet: E÷E35)
 */

import { SECTOR_ORDER } from "@/lib/data/holdings";
import type {
  EnrichedHolding,
  Fundamentals,
  Holding,
  PortfolioTotals,
  Quote,
  SectorGroup,
} from "@/lib/types";

/**
 * Combines a holding with its fetched data and computes every derived figure.
 *
 * Values that depend on a price stay `null` when the price is unavailable. We
 * never substitute zero, because a zero present value is indistinguishable from
 * a total loss once it reaches the table.
 */
export function enrichHolding(
  holding: Holding,
  quote: Quote,
  fundamentals: Fundamentals,
  totalInvestment: number,
): EnrichedHolding {
  const investment = holding.purchasePrice * holding.quantity;

  const presentValue =
    quote.currentPrice === null ? null : quote.currentPrice * holding.quantity;
  const gainLoss = presentValue === null ? null : presentValue - investment;

  return {
    ...holding,
    quote,
    fundamentals,
    investment,
    // Guard against divide-by-zero on an empty portfolio.
    portfolioShare: totalInvestment === 0 ? 0 : investment / totalInvestment,
    presentValue,
    gainLoss,
    gainLossPercent:
      gainLoss === null || investment === 0 ? null : gainLoss / investment,
  };
}

/** Sums a holding's total investment, ignoring any fetched data. */
export function sumInvestment(holdings: Holding[]): number {
  return holdings.reduce((total, h) => total + h.purchasePrice * h.quantity, 0);
}

/**
 * Groups enriched holdings into sectors with subtotals, in spreadsheet order.
 *
 * A holding whose price failed to fetch still contributes its investment to the
 * sector total but contributes nothing to present value. The sector's gain/loss
 * is therefore understated rather than wrong-by-omission, and the status bar
 * tells the user how many holdings are affected.
 */
export function groupBySector(holdings: EnrichedHolding[]): SectorGroup[] {
  // Any sector not listed in SECTOR_ORDER is appended, so a newly added sector
  // shows up rather than silently disappearing.
  const knownSectors: string[] = [...SECTOR_ORDER];
  const extraSectors = holdings
    .map((h) => h.sector)
    .filter((sector) => !knownSectors.includes(sector));
  const orderedSectors = [...knownSectors, ...new Set(extraSectors)];

  return orderedSectors
    .map((sector) => {
      const inSector = holdings.filter((h) => h.sector === sector);
      const totalInvestment = inSector.reduce((sum, h) => sum + h.investment, 0);
      const totalPresentValue = inSector.reduce(
        (sum, h) => sum + (h.presentValue ?? 0),
        0,
      );
      const totalGainLoss = totalPresentValue - totalInvestment;

      return {
        sector,
        holdings: inSector,
        totalInvestment,
        totalPresentValue,
        totalGainLoss,
        gainLossPercent:
          totalInvestment === 0 ? 0 : totalGainLoss / totalInvestment,
      };
    })
    .filter((group) => group.holdings.length > 0);
}

/** Rolls sector groups up into portfolio-wide totals. */
export function calculateTotals(sectors: SectorGroup[]): PortfolioTotals {
  const totalInvestment = sectors.reduce((sum, s) => sum + s.totalInvestment, 0);
  const totalPresentValue = sectors.reduce(
    (sum, s) => sum + s.totalPresentValue,
    0,
  );
  const totalGainLoss = totalPresentValue - totalInvestment;

  return {
    totalInvestment,
    totalPresentValue,
    totalGainLoss,
    gainLossPercent:
      totalInvestment === 0 ? 0 : totalGainLoss / totalInvestment,
  };
}
