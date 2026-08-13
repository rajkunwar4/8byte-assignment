/**
 * Renders a gain or loss with consistent colour and direction indicators.
 *
 * Used in the table cells, the sector rows, the summary cards and the analytics
 * panel, so the visual language for "up" and "down" is defined exactly once.
 *
 * The arrow glyph matters for accessibility: roughly one in twelve men has a
 * red/green colour vision deficiency, so colour alone must never be the only
 * thing distinguishing a gain from a loss.
 */

import { EMPTY_VALUE, formatCurrency, formatPercent } from "@/lib/format";

interface GainLossValueProps {
  /** The absolute gain or loss in rupees, or null when unavailable. */
  amount: number | null;
  /** The same figure as a fraction of investment, shown beside the amount. */
  percent?: number | null;
  size?: "sm" | "md" | "lg";
  /** Renders only the percentage, for compact contexts like movers lists. */
  percentOnly?: boolean;
}

const SIZES = {
  sm: "text-xs",
  md: "text-sm font-medium",
  lg: "text-2xl font-semibold",
} as const;

/** Displays a gain/loss amount, colour-coded green for a gain and red for a loss. */
export function GainLossValue({
  amount,
  percent,
  size = "md",
  percentOnly = false,
}: GainLossValueProps) {
  if (amount === null) {
    return <span className="text-tertiary">{EMPTY_VALUE}</span>;
  }

  const isGain = amount >= 0;
  const colour = isGain ? "text-gain" : "text-loss";

  return (
    <span className={`tabular whitespace-nowrap ${colour} ${SIZES[size]}`}>
      <span aria-hidden="true">{isGain ? "▲" : "▼"} </span>
      {percentOnly
        ? formatPercent(percent ?? null, true)
        : formatCurrency(Math.abs(amount))}
      {!percentOnly && percent !== undefined && percent !== null && (
        <span className={size === "lg" ? "ml-2 text-base" : "ml-1 text-xs opacity-80"}>
          {formatPercent(percent, true)}
        </span>
      )}
      {/* Spoken by screen readers in place of the arrow glyph. */}
      <span className="sr-only">{isGain ? " gain" : " loss"}</span>
    </span>
  );
}
