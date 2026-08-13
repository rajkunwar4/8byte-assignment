/**
 * Headline figures for whatever is currently on screen.
 *
 * These answer the three questions an investor asks first: what did I put in,
 * what is it worth now, and am I up or down.
 *
 * They reflect the filtered view, not the whole portfolio, so the headline
 * always agrees with the rows beneath it. That makes the filtered state
 * something the interface has to state plainly: a "Filtered" chip and the
 * portfolio-wide figure as context, so a partial total is never mistaken for
 * the full one.
 */

import { GainLossValue } from "@/components/common/GainLossValue";
import { formatCurrency } from "@/lib/format";
import type { PortfolioTotals } from "@/lib/types";

interface SummaryCardsProps {
  /** Totals for the rows currently visible. */
  totals: PortfolioTotals;
  /** Totals for the whole portfolio, shown as context while filtering. */
  portfolioTotals: PortfolioTotals;
  visibleCount: number;
  totalCount: number;
  isFiltered: boolean;
}

/** A single labelled figure. */
function Card({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-4">
      <p className="text-[11px] font-medium uppercase tracking-wide text-tertiary">
        {label}
      </p>
      <div className="tabular mt-1.5 text-2xl font-semibold tracking-tight text-primary">
        {children}
      </div>
      {hint && <p className="mt-1 text-[11px] text-tertiary">{hint}</p>}
    </div>
  );
}

/** Renders the headline totals for the current view. */
export function SummaryCards({
  totals,
  portfolioTotals,
  visibleCount,
  totalCount,
  isFiltered,
}: SummaryCardsProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Card
        label="Invested"
        hint={
          isFiltered
            ? `${visibleCount} of ${totalCount} holdings · ${formatCurrency(portfolioTotals.totalInvestment)} total`
            : `Across ${totalCount} holdings`
        }
      >
        <span className="inline-flex items-baseline gap-2">
          {formatCurrency(totals.totalInvestment)}
          {isFiltered && <FilteredChip />}
        </span>
      </Card>

      <Card
        label="Present value"
        hint={
          isFiltered
            ? `${formatCurrency(portfolioTotals.totalPresentValue)} total`
            : undefined
        }
      >
        {formatCurrency(totals.totalPresentValue)}
      </Card>

      <div className="rounded-xl border border-border-subtle bg-surface p-4">
        <p className="text-[11px] font-medium uppercase tracking-wide text-tertiary">
          {isFiltered ? "Gain / loss (filtered)" : "Overall gain / loss"}
        </p>
        <div className="mt-1.5">
          <GainLossValue
            amount={totals.totalGainLoss}
            percent={totals.gainLossPercent}
            size="lg"
          />
        </div>
        {isFiltered && (
          <p className="mt-1 text-[11px] text-tertiary">
            Whole portfolio {formatCurrency(portfolioTotals.totalGainLoss)}
          </p>
        )}
      </div>
    </div>
  );
}

/** Marks a figure as covering only part of the portfolio. */
function FilteredChip() {
  return (
    <span className="rounded border border-accent bg-accent-surface px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-accent">
      Filtered
    </span>
  );
}
