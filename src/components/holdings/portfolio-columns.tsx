"use client";

/**
 * Column definitions for the holdings table: what each column shows.
 *
 * Kept apart from PortfolioTable.tsx, which is concerned with how the table is
 * assembled, grouped and sorted. The two change for different reasons: adding a
 * column happens here, changing the layout happens there.
 *
 * Exported as a factory rather than a constant because several cells need
 * per-render context: sparkline series that arrive after first paint, medal
 * ranks, and which prices just ticked.
 */

import { createColumnHelper, tableFeatures } from "@tanstack/react-table";
import { CompanyMark } from "@/components/holdings/CompanyMark";
import { Sparkline } from "@/components/holdings/Sparkline";
import { GainLossValue } from "@/components/common/GainLossValue";
import {
  EMPTY_VALUE,
  formatCompactCurrency,
  formatNumber,
  formatPercent,
  formatPrice,
} from "@/lib/format";
import type { MedalRank } from "@/lib/analytics";
import type { FlashDirection } from "@/hooks/usePriceFlash";
import type { EnrichedHolding, Sparkline as SparklineData } from "@/lib/types";

/**
 * Sorting is handled by `lib/filters.ts` and applied before the data reaches
 * the table, so no sorting feature is registered here. That keeps one pure,
 * tested implementation of the ordering rules: including how missing values
 * are placed: rather than splitting it across two systems.
 */
export const tableFeaturesConfig = tableFeatures({});

const columnHelper = createColumnHelper<
  typeof tableFeaturesConfig,
  EnrichedHolding
>();

/** Everything the cells need that is not on the holding itself. */
export interface ColumnContext {
  sparklines: Record<string, SparklineData>;
  sparklinesLoading: boolean;
  medals: Map<string, MedalRank>;
  flashes: Map<string, FlashDirection>;
}

/** Shows the current price, the day's move, and a flash when it changes. */
function PriceCell({
  holding,
  flash,
}: {
  holding: EnrichedHolding;
  flash?: FlashDirection;
}) {
  const { currentPrice, previousClose, status } = holding.quote;

  if (currentPrice === null) {
    return (
      <span className="text-tertiary" title="Price unavailable from Yahoo Finance">
        {EMPTY_VALUE}
      </span>
    );
  }

  const dayChange =
    previousClose === null || previousClose === 0
      ? null
      : (currentPrice - previousClose) / previousClose;

  return (
    <span
      className={`inline-block rounded px-1 ${flash ? `tick-${flash}` : ""} ${
        status === "stale" ? "opacity-60" : ""
      }`}
      title={status === "stale" ? "Last known price — refresh failed" : undefined}
    >
      <span className="tabular font-medium text-primary">
        {formatPrice(currentPrice)}
      </span>
      {dayChange !== null && (
        <span
          className={`tabular block text-xs ${
            dayChange >= 0 ? "text-gain" : "text-loss"
          }`}
        >
          {formatPercent(dayChange, true)}
        </span>
      )}
    </span>
  );
}

/**
 * Shows EPS with its reporting period beneath.
 *
 * The spreadsheet's "Latest Earnings" column is `GOOGLEFINANCE(code, "EPS")`,
 * so EPS is the headline figure; the period gives it context.
 */
function EarningsCell({ holding }: { holding: EnrichedHolding }) {
  const { earningsPerShare, lastReportDate, fiscalPeriod } = holding.fundamentals;

  if (earningsPerShare === null) {
    return (
      <span
        className="text-tertiary"
        title="Google Finance does not report EPS for this stock"
      >
        {EMPTY_VALUE}
      </span>
    );
  }

  return (
    <span>
      <span className="tabular font-medium text-primary">
        {formatPrice(earningsPerShare)}
      </span>
      {(fiscalPeriod ?? lastReportDate) && (
        <span className="block text-xs text-tertiary">
          {fiscalPeriod ?? lastReportDate}
        </span>
      )}
    </span>
  );
}

/** Builds the table columns. */
export function createPortfolioColumns(context: ColumnContext) {
  const { sparklines, sparklinesLoading, medals, flashes } = context;

  return columnHelper.columns([
    columnHelper.accessor("name", {
      header: "Company",
      cell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <CompanyMark
            holdingId={row.original.id}
            name={row.original.name}
            medal={medals.get(row.original.id)}
          />
          <div className="min-w-0">
            <div className="truncate font-medium text-primary">
              {row.original.name}
            </div>
            <div className="font-mono text-[11px] text-tertiary">
              {row.original.exchangeCode}
            </div>
          </div>
        </div>
      ),
    }),
    columnHelper.display({
      id: "trend",
      header: "5-day trend",
      cell: ({ row }) => (
        <Sparkline
          points={sparklines[row.original.id]?.points ?? []}
          loading={sparklinesLoading && !sparklines[row.original.id]}
        />
      ),
    }),
    columnHelper.accessor((row) => row.quote.currentPrice, {
      id: "currentPrice",
      header: "CMP",
      cell: ({ row }) => (
        <PriceCell holding={row.original} flash={flashes.get(row.original.id)} />
      ),
    }),
    columnHelper.accessor("purchasePrice", {
      header: "Avg cost",
      cell: ({ row }) => formatPrice(row.original.purchasePrice),
    }),
    columnHelper.accessor("quantity", {
      header: "Qty",
      cell: ({ row }) => row.original.quantity.toLocaleString("en-IN"),
    }),
    columnHelper.accessor("investment", {
      header: "Invested",
      cell: ({ row }) => formatCompactCurrency(row.original.investment),
    }),
    columnHelper.accessor("presentValue", {
      header: "Present value",
      cell: ({ row }) => formatCompactCurrency(row.original.presentValue),
    }),
    columnHelper.accessor("gainLoss", {
      header: "Gain / Loss",
      cell: ({ row }) => (
        <GainLossValue
          amount={row.original.gainLoss}
          percent={row.original.gainLossPercent}
        />
      ),
    }),
    columnHelper.accessor("portfolioShare", {
      header: "Weight",
      cell: ({ row }) => formatPercent(row.original.portfolioShare),
    }),
    columnHelper.accessor((row) => row.fundamentals.peRatio, {
      id: "peRatio",
      header: "P/E",
      cell: ({ row }) => formatNumber(row.original.fundamentals.peRatio),
    }),
    columnHelper.accessor((row) => row.fundamentals.earningsPerShare, {
      id: "earningsPerShare",
      header: "Latest earnings",
      cell: ({ row }) => <EarningsCell holding={row.original} />,
    }),
  ]);
}
