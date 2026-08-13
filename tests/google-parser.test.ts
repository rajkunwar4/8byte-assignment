/**
 * Tests for the Google Finance HTML parser.
 *
 * The fixtures below reproduce the real markup captured from Google Finance
 * quote pages, including its obfuscated class names (`SwQK7`, `dO6ijd`). Those
 * names rotate whenever Google redeploys, which is exactly why the parser
 * anchors on the visible label text instead — the test asserts that behaviour
 * directly by re-running the same fixture with different class names.
 */

import { describe, expect, it } from "vitest";
import { parseGoogleFinanceHtml } from "@/lib/providers/google";

/** Markup shaped like a real quote page for a profitable company. */
const TATA_POWER_HTML = `
<div class="q5BFQ"><div class="KxsRFb"><div class="SwQK7">Previous close</div><div class="dO6ijd">₹382.00</div></div>
<div class="KxsRFb"><div class="SwQK7">Mkt. cap</div><div class="dO6ijd">1.21T</div></div>
<div class="KxsRFb"><div class="SwQK7">P/E ratio</div><div class="dO6ijd">31.48</div></div>
<div class="KxsRFb"><div class="SwQK7">EPS</div><div class="dO6ijd">₹12.07</div></div>
<div class="KxsRFb"><div class="SwQK7">Last report</div><div class="dO6ijd">Jul 28, 2026</div></div>
<div class="KxsRFb"><div class="SwQK7">Fiscal period</div><div class="dO6ijd">Q1 2027</div></div></div>
`;

/**
 * A loss-making microcap: Google omits P/E entirely and reports negative EPS.
 * Modelled on scrip 511577, which the source spreadsheet also shows as #N/A.
 */
const LOSS_MAKING_HTML = `
<div class="KxsRFb"><div class="SwQK7">Mkt. cap</div><div class="dO6ijd">572.47M</div></div>
<div class="KxsRFb"><div class="SwQK7">EPS</div><div class="dO6ijd">-₹4.60</div></div>
`;

describe("parseGoogleFinanceHtml", () => {
  it("extracts P/E, EPS and the reporting period", () => {
    const result = parseGoogleFinanceHtml(TATA_POWER_HTML);

    expect(result.peRatio).toBe(31.48);
    expect(result.earningsPerShare).toBe(12.07);
    expect(result.lastReportDate).toBe("Jul 28, 2026");
    expect(result.fiscalPeriod).toBe("Q1 2027");
    expect(result.status).toBe("live");
  });

  it("strips the rupee symbol and parses negative earnings", () => {
    // Google renders the minus before the currency symbol: "-₹4.60".
    expect(parseGoogleFinanceHtml(LOSS_MAKING_HTML).earningsPerShare).toBe(-4.6);
  });

  it("returns null for a P/E the page does not report, without throwing", () => {
    const result = parseGoogleFinanceHtml(LOSS_MAKING_HTML);

    expect(result.peRatio).toBeNull();
    expect(result.lastReportDate).toBeNull();
  });

  it("survives Google changing its CSS class names", () => {
    // The whole point of anchoring on label text: swap every obfuscated class
    // for a different one and the parser must still find the same values.
    const reskinned = TATA_POWER_HTML.replace(/SwQK7/g, "aB3xY").replace(
      /dO6ijd/g,
      "zQ9wR",
    );

    expect(parseGoogleFinanceHtml(reskinned).peRatio).toBe(31.48);
    expect(parseGoogleFinanceHtml(reskinned).earningsPerShare).toBe(12.07);
  });

  it("returns all-null fundamentals for an unrecognisable page", () => {
    const result = parseGoogleFinanceHtml("<html><body>Not found</body></html>");

    expect(result.peRatio).toBeNull();
    expect(result.earningsPerShare).toBeNull();
    expect(result.fiscalPeriod).toBeNull();
  });

  it("keeps the first value when a label appears more than once", () => {
    // Quote pages repeat these labels in the "related securities" list; the
    // first occurrence is the stock actually being viewed.
    const withRelated = `${TATA_POWER_HTML}
      <div class="KxsRFb"><div class="SwQK7">P/E ratio</div><div class="dO6ijd">99.99</div></div>`;

    expect(parseGoogleFinanceHtml(withRelated).peRatio).toBe(31.48);
  });
});
