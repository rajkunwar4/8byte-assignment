/**
 * Tests for encoding the view state into the URL and back.
 *
 * The URL is the single source of truth for filters, so a round-trip failure
 * would silently change what a shared link shows. The layout parameter is the
 * risky one: flat is the default, so the parameter marks the *exception*, and
 * reading it the wrong way round would make a shared "grouped" link open flat.
 */

import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW, type ViewState } from "@/lib/filters";
import { parseFromUrl, toQueryString } from "@/hooks/useViewState";

/** Builds a view state from the default plus overrides. */
const view = (overrides: Partial<ViewState> = {}): ViewState => ({
  ...DEFAULT_VIEW,
  ...overrides,
});

describe("toQueryString", () => {
  it("produces a clean URL for the default view", () => {
    // Nothing at its default should appear, so an untouched dashboard has a
    // bare URL rather than a string of redundant parameters.
    expect(toQueryString(DEFAULT_VIEW)).toBe("");
  });

  it("marks grouping as the exception, not flat", () => {
    expect(toQueryString(view({ flat: false }))).toBe("?layout=grouped");
    expect(toQueryString(view({ flat: true }))).toBe("");
  });

  it("encodes filters, search and sort", () => {
    const query = toQueryString(
      view({
        performance: "losers",
        sector: "Power",
        search: "suzlon",
        sort: { column: "gainLoss", direction: "desc" },
      }),
    );

    expect(query).toContain("filter=losers");
    expect(query).toContain("sector=Power");
    expect(query).toContain("q=suzlon");
    expect(query).toContain("sort=gainLoss");
    expect(query).toContain("dir=desc");
  });

  it("trims whitespace-only searches away", () => {
    expect(toQueryString(view({ search: "   " }))).toBe("");
  });
});

describe("parseFromUrl", () => {
  it("returns the default view for an empty query string", () => {
    expect(parseFromUrl("")).toEqual(DEFAULT_VIEW);
  });

  it("reads grouped layout, and treats anything else as flat", () => {
    expect(parseFromUrl("?layout=grouped").flat).toBe(false);
    expect(parseFromUrl("?layout=anything").flat).toBe(true);
    expect(parseFromUrl("").flat).toBe(true);
  });

  it("falls back to defaults for malformed values", () => {
    // The URL is user-editable, so it cannot be trusted to be well-formed.
    const parsed = parseFromUrl("?filter=nonsense&dir=sideways");

    expect(parsed.performance).toBe("all");
    expect(parsed.sort.direction).toBeNull();
  });
});

describe("round trip", () => {
  it("survives encoding and decoding unchanged", () => {
    const original = view({
      performance: "gainers",
      sector: "Technology",
      search: "tata",
      sort: { column: "presentValue", direction: "asc" },
      flat: false,
    });

    expect(parseFromUrl(toQueryString(original))).toEqual(original);
  });

  it("round-trips the default view", () => {
    expect(parseFromUrl(toQueryString(DEFAULT_VIEW))).toEqual(DEFAULT_VIEW);
  });
});
