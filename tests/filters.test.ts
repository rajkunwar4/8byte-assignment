/**
 * Tests for the table's filtering, searching and sorting.
 *
 * The cases that matter most are the ones about *missing* data: a stock with no
 * price is neither a gainer nor a loser, and must not be sorted as though its
 * value were zero. Getting that wrong would silently misrepresent the portfolio.
 */

import { describe, expect, it } from "vitest";
import {
  applyView,
  DEFAULT_VIEW,
  filterHoldings,
  flattenSectors,
  hasActiveFilters,
  matchesSearch,
  matchingSectors,
  nextSortState,
  sortHoldings,
  type ViewState,
} from "@/lib/filters";
import { calculateTotals } from "@/lib/portfolio";
import { makeHolding, makeSector } from "./fixtures";

/** Builds a view state from the default plus overrides. */
const view = (overrides: Partial<ViewState> = {}): ViewState => ({
  ...DEFAULT_VIEW,
  ...overrides,
});

const winner = makeHolding({
  id: "winner",
  name: "Alpha Corp",
  sector: "Technology",
  currentPrice: 200,
});
const loser = makeHolding({
  id: "loser",
  name: "Beta Industries",
  sector: "Power",
  exchangeCode: "500400",
  currentPrice: 50,
});
const priceless = makeHolding({
  id: "priceless",
  name: "Gamma Holdings",
  sector: "Power",
  currentPrice: null,
});

describe("nextSortState", () => {
  it("starts a newly clicked column ascending", () => {
    expect(nextSortState({ column: null, direction: null }, "gainLoss")).toEqual({
      column: "gainLoss",
      direction: "asc",
    });
  });

  it("cycles ascending to descending to off on the active column", () => {
    const asc = nextSortState({ column: null, direction: null }, "gainLoss");
    const desc = nextSortState(asc, "gainLoss");
    const off = nextSortState(desc, "gainLoss");

    expect(desc).toEqual({ column: "gainLoss", direction: "desc" });
    // The third click must return to the source ordering, not loop to ascending.
    expect(off).toEqual({ column: null, direction: null });
  });

  it("switching columns restarts at ascending", () => {
    const desc = { column: "gainLoss", direction: "desc" } as const;
    expect(nextSortState(desc, "name")).toEqual({
      column: "name",
      direction: "asc",
    });
  });
});

describe("sortHoldings", () => {
  const holdings = [loser, winner, priceless];

  it("returns the input order when no sort is active", () => {
    expect(sortHoldings(holdings, { column: null, direction: null })).toEqual(
      holdings,
    );
  });

  it("sorts ascending and descending by a numeric column", () => {
    const asc = sortHoldings(holdings, { column: "gainLoss", direction: "asc" });
    const desc = sortHoldings(holdings, { column: "gainLoss", direction: "desc" });

    expect(asc[0].id).toBe("loser");
    expect(desc[0].id).toBe("winner");
  });

  it("keeps holdings with no value at the bottom in both directions", () => {
    const asc = sortHoldings(holdings, { column: "gainLoss", direction: "asc" });
    const desc = sortHoldings(holdings, { column: "gainLoss", direction: "desc" });

    // "Sort by P/E ascending" must not lead with the stocks that have no P/E.
    expect(asc.at(-1)?.id).toBe("priceless");
    expect(desc.at(-1)?.id).toBe("priceless");
  });

  it("sorts names alphabetically", () => {
    const asc = sortHoldings(holdings, { column: "name", direction: "asc" });
    expect(asc.map((h) => h.name)).toEqual([
      "Alpha Corp",
      "Beta Industries",
      "Gamma Holdings",
    ]);
  });

  it("does not mutate the input array", () => {
    const original = [...holdings];
    sortHoldings(holdings, { column: "gainLoss", direction: "asc" });
    expect(holdings).toEqual(original);
  });
});

describe("matchesSearch", () => {
  it("matches an empty query against everything", () => {
    expect(matchesSearch(winner, "   ")).toBe(true);
  });

  it("matches on company name, case-insensitively", () => {
    expect(matchesSearch(winner, "alpha")).toBe(true);
    expect(matchesSearch(winner, "ALPHA")).toBe(true);
  });

  it("matches on exchange code, so a BSE scrip number finds its stock", () => {
    expect(matchesSearch(loser, "500400")).toBe(true);
  });

  it("matches on sector", () => {
    expect(matchesSearch(loser, "power")).toBe(true);
  });

  it("rejects a non-match", () => {
    expect(matchesSearch(winner, "zzz")).toBe(false);
  });
});

describe("filterHoldings", () => {
  const holdings = [winner, loser, priceless];

  it("returns everything by default", () => {
    expect(filterHoldings(holdings, view())).toHaveLength(3);
  });

  it("excludes unpriced holdings from both gainers and losers", () => {
    // A holding with no price is unknown, not flat — it belongs in neither.
    const gainers = filterHoldings(holdings, view({ performance: "gainers" }));
    const losers = filterHoldings(holdings, view({ performance: "losers" }));

    expect(gainers.map((h) => h.id)).toEqual(["winner"]);
    expect(losers.map((h) => h.id)).toEqual(["loser"]);
  });

  it("filters by sector", () => {
    const power = filterHoldings(holdings, view({ sector: "Power" }));
    expect(power.map((h) => h.id)).toEqual(["loser", "priceless"]);
  });

  it("combines sector, performance and search", () => {
    const result = filterHoldings(
      holdings,
      view({ sector: "Power", performance: "losers", search: "beta" }),
    );
    expect(result.map((h) => h.id)).toEqual(["loser"]);
  });
});

describe("applyView", () => {
  const sectors = [
    makeSector("Technology", [winner]),
    makeSector("Power", [loser, priceless]),
  ];

  it("drops sectors left empty by a filter", () => {
    const result = applyView(sectors, view({ sector: "Power" }));
    expect(result.map((s) => s.sector)).toEqual(["Power"]);
  });

  it("recomputes subtotals from the surviving rows", () => {
    // Otherwise a filtered view would show totals that do not match its rows.
    const [power] = applyView(sectors, view({ performance: "losers" }));

    expect(power.holdings.map((h) => h.id)).toEqual(["loser"]);
    expect(power.totalInvestment).toBe(loser.investment);
    expect(power.totalPresentValue).toBe(loser.presentValue);
  });

  it("applies the sort within each sector", () => {
    const both = makeSector("Power", [loser, winner]);
    const [sorted] = applyView([both], {
      ...DEFAULT_VIEW,
      sort: { column: "gainLoss", direction: "desc" },
    });

    expect(sorted.holdings[0].id).toBe("winner");
  });
});

describe("flattenSectors", () => {
  it("ranks across every sector rather than within each one", () => {
    const sectors = [
      makeSector("Technology", [loser]),
      makeSector("Power", [winner]),
    ];

    const flat = flattenSectors(sectors, {
      column: "gainLoss",
      direction: "desc",
    });

    // Grouped, `winner` would stay under Power; flat, it leads outright.
    expect(flat.map((h) => h.id)).toEqual(["winner", "loser"]);
  });
});

describe("DEFAULT_VIEW", () => {
  it("opens as a flat list", () => {
    // The table defaults to one ranked list rather than sector groups; the
    // sector strip above it carries the sector totals the brief requires.
    expect(DEFAULT_VIEW.flat).toBe(true);
  });
});

describe("matchingSectors", () => {
  const sectors = [
    makeSector("Technology", [winner]),
    makeSector("Power", [loser, priceless]),
  ];

  it("returns nothing for an empty query", () => {
    // An empty palette query should list holdings and actions, not every
    // sector as well.
    expect(matchingSectors(sectors, "  ")).toEqual([]);
  });

  it("matches a partial name, case-insensitively", () => {
    expect(matchingSectors(sectors, "pow")).toEqual([
      { sector: "Power", holdingCount: 2 },
    ]);
    expect(matchingSectors(sectors, "POWER")).toHaveLength(1);
  });

  it("reports the holding count for each match", () => {
    expect(matchingSectors(sectors, "tech")).toEqual([
      { sector: "Technology", holdingCount: 1 },
    ]);
  });

  it("does not match a sector because one of its holdings matches", () => {
    // "Beta Industries" sits in Power, but searching its name must not offer
    // the whole Power sector as a jump-target.
    expect(matchingSectors(sectors, "beta")).toEqual([]);
  });
});

describe("filtered totals", () => {
  it("sum to exactly the rows left visible", () => {
    // The headline cards are computed this way, so they must never disagree
    // with the table beneath them.
    const sectors = [
      makeSector("Technology", [winner]),
      makeSector("Power", [loser, priceless]),
    ];

    const visible = applyView(sectors, view({ sector: "Power" }));
    const totals = calculateTotals(visible);
    const rows = visible.flatMap((sector) => sector.holdings);

    expect(totals.totalInvestment).toBe(
      rows.reduce((sum, h) => sum + h.investment, 0),
    );
    expect(totals.totalPresentValue).toBe(
      rows.reduce((sum, h) => sum + (h.presentValue ?? 0), 0),
    );
    // And they must differ from the unfiltered portfolio, or the cards are
    // not actually responding to the filter.
    expect(totals.totalInvestment).not.toBe(
      calculateTotals(sectors).totalInvestment,
    );
  });
});

describe("hasActiveFilters", () => {
  it("is false for the default view", () => {
    expect(hasActiveFilters(DEFAULT_VIEW)).toBe(false);
  });

  it("ignores layout, which is a display preference not a filter", () => {
    // Grouping is the non-default now that flat leads, but switching to it
    // still must not light up the "clear filters" affordance.
    expect(hasActiveFilters(view({ flat: false }))).toBe(false);
  });

  it("is true once a filter or search is set", () => {
    expect(hasActiveFilters(view({ performance: "losers" }))).toBe(true);
    expect(hasActiveFilters(view({ sector: "Power" }))).toBe(true);
    expect(hasActiveFilters(view({ search: "tata" }))).toBe(true);
  });
});
