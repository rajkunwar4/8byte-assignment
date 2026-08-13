/**
 * Filtering, searching and sorting for the holdings table.
 *
 * All pure functions over plain arrays: no React, no I/O. With 26 holdings
 * every one of these runs in well under a millisecond, so the table filters and
 * sorts entirely on the client with no refetch, and the logic stays testable in
 * isolation from the components that use it.
 */

import type { EnrichedHolding, SectorGroup } from "@/lib/types";

/** Which holdings to show, by performance. */
export type PerformanceFilter = "all" | "gainers" | "losers";

/** Columns the table can be sorted by. */
export type SortColumn =
  | "name"
  | "purchasePrice"
  | "quantity"
  | "investment"
  | "portfolioShare"
  | "currentPrice"
  | "presentValue"
  | "gainLoss"
  | "gainLossPercent"
  | "peRatio"
  | "earningsPerShare";

/**
 * Sort state for one column.
 *
 * `null` is a real state, not an absence: the header cycles
 * none → ascending → descending → none, so the user can always get back to the
 * spreadsheet's original ordering.
 */
export type SortDirection = "asc" | "desc" | null;

export interface SortState {
  column: SortColumn | null;
  direction: SortDirection;
}

/** Everything the toolbar controls, in one object. */
export interface ViewState {
  performance: PerformanceFilter;
  /** A sector name, or "all". */
  sector: string;
  /** Free-text query over company name and exchange code. */
  search: string;
  sort: SortState;
  /** False groups rows under sector headers; true shows one flat ranked list. */
  flat: boolean;
}

/**
 * The view a first-time visitor sees: everything, unsorted, as one flat list.
 *
 * Flat rather than grouped because the first question is usually "how is the
 * portfolio doing" rather than "how is each sector doing", and because sorting
 * a flat list ranks the whole book instead of ranking within each sector. The
 * sector totals the brief asks for stay visible in the sector strip above the
 * table regardless of this setting, and grouping is one click away.
 */
export const DEFAULT_VIEW: ViewState = {
  performance: "all",
  sector: "all",
  search: "",
  sort: { column: null, direction: null },
  flat: true,
};

/**
 * Advances a column's sort state by one click.
 *
 * Clicking a new column starts it ascending. Clicking the active column cycles
 * ascending → descending → off, so there is always a way back to the source
 * ordering without reloading.
 */
export function nextSortState(
  current: SortState,
  column: SortColumn,
): SortState {
  if (current.column !== column) {
    return { column, direction: "asc" };
  }
  if (current.direction === "asc") {
    return { column, direction: "desc" };
  }
  return { column: null, direction: null };
}

/**
 * Extracts the value a column sorts on.
 *
 * Returns `null` for missing data so {@link sortHoldings} can push those rows
 * to the bottom rather than treating them as zero: a stock with no price is
 * unknown, not worthless.
 */
function sortValue(
  holding: EnrichedHolding,
  column: SortColumn,
): string | number | null {
  switch (column) {
    case "name":
      return holding.name.toLowerCase();
    case "purchasePrice":
      return holding.purchasePrice;
    case "quantity":
      return holding.quantity;
    case "investment":
      return holding.investment;
    case "portfolioShare":
      return holding.portfolioShare;
    case "currentPrice":
      return holding.quote.currentPrice;
    case "presentValue":
      return holding.presentValue;
    case "gainLoss":
      return holding.gainLoss;
    case "gainLossPercent":
      return holding.gainLossPercent;
    case "peRatio":
      return holding.fundamentals.peRatio;
    case "earningsPerShare":
      return holding.fundamentals.earningsPerShare;
  }
}

/**
 * Sorts holdings by a column.
 *
 * Rows with no value for the column always sink to the bottom, in both
 * directions: otherwise "sort by P/E ascending" would lead with the stocks
 * that have no P/E at all, which is never what the user meant.
 */
export function sortHoldings(
  holdings: EnrichedHolding[],
  sort: SortState,
): EnrichedHolding[] {
  if (!sort.column || !sort.direction) {
    return holdings;
  }

  const column = sort.column;
  const factor = sort.direction === "asc" ? 1 : -1;

  return [...holdings].sort((a, b) => {
    const left = sortValue(a, column);
    const right = sortValue(b, column);

    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;

    if (typeof left === "string" && typeof right === "string") {
      return left.localeCompare(right) * factor;
    }
    return ((left as number) - (right as number)) * factor;
  });
}

/**
 * Tests whether a holding matches a free-text query.
 *
 * Matches company name and exchange code, so both "Tata" and "500400" find
 * Tata Power. Case- and whitespace-insensitive.
 */
export function matchesSearch(holding: EnrichedHolding, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return true;
  }
  return (
    holding.name.toLowerCase().includes(needle) ||
    holding.exchangeCode.toLowerCase().includes(needle) ||
    holding.sector.toLowerCase().includes(needle)
  );
}

/** A sector offered as a jump-target in the command palette. */
export interface SectorMatch {
  sector: string;
  holdingCount: number;
}

/**
 * Finds sectors whose name matches a query.
 *
 * Used by the command palette to offer the sector itself as a result: typing
 * "pow" should let you jump straight to Power rather than only listing the four
 * stocks that happen to sit in it.
 *
 * Deliberately a substring match on the sector name only: matching a sector
 * because one of its holdings matched would surface every sector for almost any
 * query.
 */
export function matchingSectors(
  sectors: SectorGroup[],
  query: string,
): SectorMatch[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return [];
  }

  return sectors
    .filter((sector) => sector.sector.toLowerCase().includes(needle))
    .map((sector) => ({
      sector: sector.sector,
      holdingCount: sector.holdings.length,
    }));
}

/**
 * Applies the performance, sector and search filters.
 *
 * A holding with no price is neither a gainer nor a loser: it is unknown: so
 * it is excluded from both rather than counted as flat.
 */
export function filterHoldings(
  holdings: EnrichedHolding[],
  view: ViewState,
): EnrichedHolding[] {
  return holdings.filter((holding) => {
    if (view.sector !== "all" && holding.sector !== view.sector) {
      return false;
    }
    if (!matchesSearch(holding, view.search)) {
      return false;
    }
    if (view.performance === "gainers") {
      return holding.gainLoss !== null && holding.gainLoss > 0;
    }
    if (view.performance === "losers") {
      return holding.gainLoss !== null && holding.gainLoss < 0;
    }
    return true;
  });
}

/**
 * Applies the whole view: filter, then sort: to the sector groups.
 *
 * Sector subtotals are recomputed from the surviving rows, so a filtered view
 * shows the totals of what is actually on screen rather than the unfiltered
 * figures, which would not add up.
 *
 * Empty sectors are dropped so filtering never leaves stranded headers.
 */
export function applyView(
  sectors: SectorGroup[],
  view: ViewState,
): SectorGroup[] {
  return sectors
    .map((sector) => {
      const holdings = sortHoldings(
        filterHoldings(sector.holdings, view),
        view.sort,
      );
      const totalInvestment = holdings.reduce((sum, h) => sum + h.investment, 0);
      const totalPresentValue = holdings.reduce(
        (sum, h) => sum + (h.presentValue ?? 0),
        0,
      );
      const totalGainLoss = totalPresentValue - totalInvestment;

      return {
        ...sector,
        holdings,
        totalInvestment,
        totalPresentValue,
        totalGainLoss,
        gainLossPercent:
          totalInvestment === 0 ? 0 : totalGainLoss / totalInvestment,
      };
    })
    .filter((sector) => sector.holdings.length > 0);
}

/**
 * Flattens sector groups into a single ranked list.
 *
 * Used by the "Flat list" toggle, where the question is "what is my best
 * holding overall?" rather than "how is each sector doing?". Sorting is
 * re-applied across the whole set, since sorting within groups would only rank
 * within each sector.
 */
export function flattenSectors(
  sectors: SectorGroup[],
  sort: SortState,
): EnrichedHolding[] {
  return sortHoldings(
    sectors.flatMap((sector) => sector.holdings),
    sort,
  );
}

/** Counts holdings per sector, for the sector dropdown's badges. */
export function countBySector(sectors: SectorGroup[]): Map<string, number> {
  return new Map(sectors.map((s) => [s.sector, s.holdings.length]));
}

/** Whether the view differs from the default, i.e. whether to offer a reset. */
export function hasActiveFilters(view: ViewState): boolean {
  return (
    view.performance !== "all" ||
    view.sector !== "all" ||
    view.search.trim() !== ""
  );
}
