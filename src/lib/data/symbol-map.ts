/**
 * Corrections reconciling the spreadsheet's codes with what the data sources
 * accept. Two independent problems, so two maps.
 */

/**
 * BSE scrip code to Yahoo ticker.
 *
 * Yahoo does not reliably accept numeric scrip codes: 500400.BO, 532174.BO and
 * 542651.BO all return "No data found, symbol may be delisted" while the NSE
 * equivalents resolve. Google Finance needs none of this (it takes 500400:BOM
 * directly), so this map is Yahoo-specific.
 *
 * Every entry was checked against Yahoo. resolveSymbols falls back to a live
 * search for anything missing, so this is a fast path rather than a hard
 * requirement.
 */
export const BSE_CODE_TO_YAHOO_SYMBOL: Record<string, string> = {
  // Financials
  "532174": "ICICIBANK.NS",
  "544252": "BAJAJHFL.NS",
  // BSE-only (now listed as Mantra Capital), so it has no NSE equivalent.
  "511577": "511577.BO",

  // Technology
  "542651": "KPITTECH.NS",
  "544028": "TATATECH.NS",
  "544107": "BLSE.NS",
  "532790": "TANLA.NS",

  // Consumer
  "532540": "TATACONSUM.NS",
  "500331": "PIDILITIND.NS",

  // Power
  "500400": "TATAPOWER.NS",
  "542323": "KPIGREEN.NS",
  "532667": "SUZLON.NS",
  "542851": "GENSOL.NS",

  // Pipes
  "543517": "HARIOMPIPE.NS",
  "542652": "POLYCAB.NS",

  // Others
  "543318": "CLEAN.NS",
  "506401": "DEEPAKNTR.NS",
  "541557": "FINEORG.NS",
  "533282": "GRAVITA.NS",
  "540719": "SBILIFE.NS",
};

/** A security that has been renamed or re-listed since the spreadsheet was written. */
interface RenamedSecurity {
  /** The current Yahoo symbol. */
  yahoo: string;
  /** The current Google Finance path segment, `TICKER:EXCHANGE`. */
  google: string;
  /** What happened, so the correction is auditable rather than magic. */
  note: string;
}

/**
 * Codes that no longer exist because of a corporate action.
 *
 * Why: the spreadsheet is a point-in-time snapshot, and companies rename,
 * merge and re-list. A stale code fails on *both* sources at once, which is how
 * you tell it apart from a format problem, so these overrides carry the code
 * for each source rather than just Yahoo's.
 */
export const RENAMED_SECURITIES: Record<string, RenamedSecurity> = {
  LTIM: {
    yahoo: "LTM.NS",
    google: "LTM:NSE",
    note: "LTIMindtree now trades as LTM Limited; the old LTIM ticker returns no data on either source.",
  },
};
