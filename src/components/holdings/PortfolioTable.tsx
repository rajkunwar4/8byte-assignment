"use client";

/**
 * The holdings table.
 *
 * Two layouts from one component. Grouped is the default and matches the
 * source spreadsheet: each sector opens with a subtotal row, then its holdings.
 * Flat drops the grouping so a sort ranks the whole portfolio at once —
 * "what is my single best holding?" is a different question from "how is each
 * sector doing?", and grouped sorting can only answer the second.
 *
 * Filtering and sorting are applied upstream by `lib/filters.ts`; this component
 * renders whatever it is given.
 */

import { memo, useMemo } from "react";
import { useTable } from "@tanstack/react-table";
import { GainLossValue } from "@/components/common/GainLossValue";
import {
  ariaSortFor,
  SortableHeader,
} from "@/components/holdings/SortableHeader";
import {
  createPortfolioColumns,
  tableFeaturesConfig,
  type ColumnContext,
} from "@/components/holdings/portfolio-columns";
import { formatCompactCurrency } from "@/lib/format";
import type { SortColumn, SortState } from "@/lib/filters";
import type { EnrichedHolding, SectorGroup } from "@/lib/types";

/**
 * Which columns can be sorted, and how their headers align.
 *
 * The trend column is excluded: sorting by the shape of a line is not a
 * meaningful operation.
 */
const SORTABLE: Partial<Record<string, SortColumn>> = {
  name: "name",
  currentPrice: "currentPrice",
  purchasePrice: "purchasePrice",
  quantity: "quantity",
  investment: "investment",
  presentValue: "presentValue",
  gainLoss: "gainLoss",
  portfolioShare: "portfolioShare",
  peRatio: "peRatio",
  earningsPerShare: "earningsPerShare",
};

interface PortfolioTableProps {
  sectors: SectorGroup[];
  /** Pre-flattened rows, used when `flat` is true. */
  flatHoldings: EnrichedHolding[];
  flat: boolean;
  sort: SortState;
  onSort: (column: SortColumn) => void;
  onSelect: (holding: EnrichedHolding) => void;
  columnContext: ColumnContext;
}

/** Renders the holdings table in either grouped or flat layout. */
export function PortfolioTable({
  sectors,
  flatHoldings,
  flat,
  sort,
  onSort,
  onSelect,
  columnContext,
}: PortfolioTableProps) {
  // Rebuilt only when the per-render context actually changes, so the column
  // array stays referentially stable across the 15-second refresh.
  const columns = useMemo(
    () => createPortfolioColumns(columnContext),
    [columnContext],
  );

  const data = flat ? flatHoldings : sectors.flatMap((s) => s.holdings);
  const table = useTable({ features: tableFeaturesConfig, columns, data });

  const rowsById = new Map(
    table.getRowModel().rows.map((row) => [row.original.id, row]),
  );

  /** Renders one holding's row, looked up from the table's row model. */
  const renderRow = (holding: EnrichedHolding) => {
    const row = rowsById.get(holding.id);
    if (!row) return null;

    return (
      <HoldingRow
        key={holding.id}
        onSelect={() => onSelect(holding)}
        name={holding.name}
        cells={row.getAllCells().map((cell) => ({
          id: cell.id,
          content: <table.FlexRender cell={cell} />,
        }))}
      />
    );
  };

  return (
    // `relative` is load-bearing: the visually-hidden "gain"/"loss" labels are
    // absolutely positioned, and without a positioned ancestor their containing
    // block is the document, so they escape this scroller and stretch the page.
    <div className="relative overflow-x-auto rounded-xl border border-border-subtle bg-surface">
      <table className="w-full min-w-[74rem] border-collapse">
        <caption className="sr-only">
          Portfolio holdings{flat ? "" : ", grouped by sector"}, with cost,
          current value and gain or loss for each.
        </caption>

        <thead className="sticky top-0 z-10 bg-surface-muted">
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id} className="border-b border-border-subtle">
              {headerGroup.headers.map((header, index) => {
                const sortColumn = SORTABLE[header.column.id];
                const isFirst = index === 0;

                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={sortColumn ? ariaSortFor(sort, sortColumn) : undefined}
                    className={`whitespace-nowrap px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-secondary ${
                      isFirst
                        ? "sticky left-0 z-10 bg-surface-muted text-left"
                        : "text-right"
                    }`}
                  >
                    {sortColumn ? (
                      <SortableHeader
                        label={String(header.column.columnDef.header)}
                        column={sortColumn}
                        sort={sort}
                        onSort={onSort}
                        align={isFirst ? "left" : "right"}
                      />
                    ) : (
                      String(header.column.columnDef.header)
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>

        {flat ? (
          <tbody>{flatHoldings.map(renderRow)}</tbody>
        ) : (
          sectors.map((sector) => (
            <tbody key={sector.sector}>
              <SectorSummaryRow sector={sector} />
              {sector.holdings.map(renderRow)}
            </tbody>
          ))
        )}
      </table>
    </div>
  );
}

/**
 * One holding's row.
 *
 * Memoised because the whole table re-renders every 15 seconds, but only the
 * rows whose prices actually moved need repainting.
 */
const HoldingRow = memo(function HoldingRow({
  cells,
  name,
  onSelect,
}: {
  cells: Array<{ id: string; content: React.ReactNode }>;
  name: string;
  onSelect: () => void;
}) {
  return (
    <tr
      onClick={onSelect}
      // Rows are interactive, so they must be reachable and activatable by
      // keyboard as well as pointer.
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
      aria-label={`View details for ${name}`}
      className="cursor-pointer border-b border-border-subtle transition-colors last:border-0 hover:bg-surface-hover"
    >
      {cells.map((cell, index) => (
        <td
          key={cell.id}
          className={`px-3 py-2.5 text-sm ${
            index === 0
              ? "sticky left-0 bg-surface text-left"
              : "tabular text-right text-secondary"
          }`}
        >
          {cell.content}
        </td>
      ))}
    </tr>
  );
});

/** A sector's subtotal row, aligned to the data columns beneath it. */
function SectorSummaryRow({ sector }: { sector: SectorGroup }) {
  return (
    <tr className="bg-surface-sunken">
      <th
        scope="rowgroup"
        className="sticky left-0 bg-surface-sunken px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-secondary"
      >
        {sector.sector}
        <span className="ml-1.5 font-normal normal-case text-tertiary">
          {sector.holdings.length}
        </span>
      </th>
      {/* trend, CMP, avg cost, qty */}
      <td colSpan={4} />
      <td className="tabular px-3 py-2 text-right text-xs font-semibold text-primary">
        {formatCompactCurrency(sector.totalInvestment)}
      </td>
      <td className="tabular px-3 py-2 text-right text-xs font-semibold text-primary">
        {formatCompactCurrency(sector.totalPresentValue)}
      </td>
      <td className="px-3 py-2 text-right">
        <GainLossValue
          amount={sector.totalGainLoss}
          percent={sector.gainLossPercent}
          size="sm"
        />
      </td>
      {/* weight, P/E, earnings */}
      <td colSpan={3} />
    </tr>
  );
}
