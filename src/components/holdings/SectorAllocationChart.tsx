"use client";

/**
 * Left half of the sector panel: where the money is allocated, at a glance.
 *
 * The donut answers *relative weight*: a column of rupee figures does not
 * show at a glance that Technology is a fifth of the book, but a donut does.
 * The rows beneath it are the donut's legend (sector name, share, gain/loss)
 * and double as the fastest way to filter, since clicking a row is quicker
 * than opening the toolbar's sector dropdown.
 *
 * Built from the unfiltered sectors on purpose. Deriving it from the
 * filtered view would leave a single row the moment you picked a sector, with
 * no way back: a filter control has to keep showing the options you did not
 * choose. Selecting a sector here is what populates `SectorHoldingsChart` to
 * the right.
 *
 * Allocation is by investment rather than present value, so the slices reflect
 * a deliberate allocation decision rather than shifting every time prices move.
 */

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { GainLossValue } from "@/components/common/GainLossValue";
import { analyseConcentration } from "@/lib/analytics";
import {
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
} from "@/lib/format";
import { FALLBACK_COLOUR, SECTOR_COLOURS } from "@/lib/sector-colors";
import type { PortfolioTotals, SectorGroup } from "@/lib/types";

interface SectorAllocationChartProps {
  /** Every sector, unfiltered: this is an overview, not a filtered view. */
  sectors: SectorGroup[];
  totals: PortfolioTotals;
  activeSector: string;
  onSelectSector: (sector: string) => void;
}

/** Renders the sector allocation donut and its legend. */
export function SectorAllocationChart({
  sectors,
  totals,
  activeSector,
  onSelectSector,
}: SectorAllocationChartProps) {
  const totalInvestment = sectors.reduce(
    (sum, sector) => sum + sector.totalInvestment,
    0,
  );

  const data = sectors.map((sector) => ({
    name: sector.sector,
    value: sector.totalInvestment,
    share: totalInvestment === 0 ? 0 : sector.totalInvestment / totalInvestment,
  }));

  const holdings = sectors.flatMap((sector) => sector.holdings);
  const concentration = analyseConcentration(
    holdings,
    sectors,
    totals.totalInvestment,
  );

  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-4">
      <h2 className="text-xs font-semibold text-primary">Sector allocation</h2>
      <p className="text-[11px] text-tertiary">By amount invested</p>

      <div className="relative mt-2 h-[190px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              // Explicit pixel radii, not percentages. Percentage radii resolve
              // to nothing in Recharts 3: the legend and tooltip render but no
              // slices appear, with no error to explain it.
              innerRadius={52}
              outerRadius={82}
              paddingAngle={2}
              isAnimationActive={false}
              onClick={(slice: { name?: string }) =>
                slice.name &&
                onSelectSector(slice.name === activeSector ? "all" : slice.name)
              }
              className="cursor-pointer focus:outline-none"
            >
              {data.map((entry) => (
                <Cell
                  key={entry.name}
                  fill={SECTOR_COLOURS[entry.name] ?? FALLBACK_COLOUR}
                  // Dim the sectors that are filtered out, so the chart shows
                  // the current selection rather than ignoring it.
                  opacity={
                    activeSector === "all" || activeSector === entry.name
                      ? 1
                      : 0.25
                  }
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, _name, item) => [
                `${formatCurrency(typeof value === "number" ? value : null)} · ${formatPercent(
                  typeof item?.payload?.share === "number"
                    ? item.payload.share
                    : null,
                )}`,
                item?.payload?.name ?? "",
              ]}
              contentStyle={{
                fontSize: 11,
                borderRadius: 8,
                border: "1px solid var(--border-subtle)",
                background: "var(--surface)",
                color: "var(--text-primary)",
              }}
            />
          </PieChart>
        </ResponsiveContainer>

        {/* Centre label: the donut hole is otherwise dead space, and the
            portfolio total is the one figure that ties every slice together. */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] uppercase tracking-wide text-tertiary">
            Invested
          </span>
          <span className="tabular text-sm font-semibold text-primary">
            {formatCompactCurrency(totalInvestment)}
          </span>
        </div>
      </div>

      {/* The donut's legend — a click here is equivalent to clicking the
          matching slice, so the row is a toggle rather than a one-way trip
          into a filtered view. */}
      <ul className="mt-3 grid grid-cols-1 gap-0.5 sm:grid-cols-2">
        {data.map((entry) => {
          const sector = sectors.find((s) => s.sector === entry.name);
          const isActive = activeSector === entry.name;

          return (
            <li key={entry.name}>
              <button
                type="button"
                onClick={() =>
                  onSelectSector(isActive ? "all" : entry.name)
                }
                aria-pressed={isActive}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                  isActive ? "bg-accent-surface" : "hover:bg-surface-hover"
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full transition-opacity"
                  style={{
                    backgroundColor: SECTOR_COLOURS[entry.name] ?? FALLBACK_COLOUR,
                    opacity: activeSector === "all" || isActive ? 1 : 0.4,
                  }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-primary">
                  {entry.name}
                </span>
                <span className="shrink-0 tabular text-[11px] text-tertiary">
                  {formatPercent(entry.share)}
                </span>
                {sector && (
                  <span className="shrink-0">
                    <GainLossValue
                      amount={sector.totalGainLoss}
                      percent={sector.gainLossPercent}
                      size="sm"
                      percentOnly
                    />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {concentration.flags.length > 0 && (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border-subtle pt-2.5 text-[11px] text-warning">
          {concentration.flags.map((flag) => (
            <span key={flag.label} className="inline-flex items-center gap-1">
              <span aria-hidden="true">⚠</span>
              {flag.label} — {formatPercent(flag.share)}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
