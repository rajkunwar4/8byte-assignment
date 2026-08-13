/**
 * Display formatting, in one place so every number reads the same way and the
 * "what do we show when a value is missing" decision is made once.
 */

/** Shown wherever a value is unavailable. Never show 0 for missing data. */
export const EMPTY_VALUE = "—";

/** Indian lakh/crore grouping, whole rupees. */
const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** Prices need paise precision; totals do not. */
const priceFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** e.g. "₹1,54,306". */
export function formatCurrency(value: number | null): string {
  return value === null ? EMPTY_VALUE : currencyFormatter.format(value);
}

/** e.g. "₹1,700.15". */
export function formatPrice(value: number | null): string {
  return value === null ? EMPTY_VALUE : priceFormatter.format(value);
}

/**
 * Lakh/crore shorthand, e.g. "₹1.54L".
 *
 * Full amounts are wide enough to force horizontal scrolling when several money
 * columns sit side by side. The exact figure is in the row's detail panel.
 */
export function formatCompactCurrency(value: number | null): string {
  if (value === null) {
    return EMPTY_VALUE;
  }

  const magnitude = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  // 1 crore = 10,000,000 and 1 lakh = 100,000. Indian investors read these,
  // not millions.
  if (magnitude >= 10_000_000) {
    const crore = magnitude / 10_000_000;
    // Large caps run to lakhs of crores, where "₹1123335.90Cr" is unreadable.
    return crore >= 1_000
      ? `${sign}₹${Math.round(crore).toLocaleString("en-IN")} Cr`
      : `${sign}₹${crore.toFixed(2)}Cr`;
  }
  if (magnitude >= 100_000) {
    return `${sign}₹${(magnitude / 100_000).toFixed(2)}L`;
  }
  if (magnitude >= 1_000) {
    return `${sign}₹${(magnitude / 1_000).toFixed(1)}K`;
  }
  return `${sign}₹${magnitude.toFixed(0)}`;
}

/** Formats a fraction as a percentage: 0.1762 becomes "17.62%". */
export function formatPercent(fraction: number | null, withSign = false): string {
  if (fraction === null) {
    return EMPTY_VALUE;
  }
  const percent = fraction * 100;
  const sign = withSign && percent > 0 ? "+" : "";
  return `${sign}${percent.toFixed(2)}%`;
}

/** A plain number such as a P/E ratio or EPS. */
export function formatNumber(value: number | null, decimals = 2): string {
  return value === null ? EMPTY_VALUE : value.toFixed(decimals);
}

/** Local clock time, e.g. "19:17:46". */
export function formatClockTime(isoTimestamp: string | null): string {
  return isoTimestamp === null
    ? EMPTY_VALUE
    : new Date(isoTimestamp).toLocaleTimeString();
}
