"use client";

/**
 * Right half of the sector panel: the selected sector split by stock.
 *
 * Deliberately empty until a sector is chosen in `SectorAllocationChart` to
 * the left: this is a drill-down, not a second overview, and showing all 26
 * holdings here by default would just repeat the table beneath it. Once a
 * sector is active, this mirrors the donut beside it exactly (same radii,
 * same centre-label treatment, same legend shape), just one level down: each
 * slice is a holding instead of a sector, coloured in shades of that sector's
 * own hue so the connection to the slice you clicked stays visible.
 *
 * Clicking a slice or a legend row opens that holding's detail panel: the
 * same one the table opens, so this doubles as a quick way into a single
 * stock's numbers without scrolling to find its row.
 */

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { GainLossValue } from "@/components/common/GainLossValue";
import { formatCompactCurrency, formatCurrency, formatPercent } from "@/lib/format";
import { sectorColor, sequentialShades } from "@/lib/sector-colors";
import type { EnrichedHolding, SectorGroup } from "@/lib/types";

interface SectorHoldingsChartProps {
  /** The sector to break down, or null when none is selected. */
  sector: SectorGroup | null;
  onClear: () => void;
  onSelectHolding: (holding: EnrichedHolding) => void;
}

/** Renders a donut breakdown of one sector's holdings, or a prompt to pick one. */
export function SectorHoldingsChart({
  sector,
  onClear,
  onSelectHolding,
}: SectorHoldingsChartProps) {
  if (!sector) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle bg-surface p-4 text-center">
        <span className="text-2xl" aria-hidden="true">
          ◔
        </span>
        <p className="mt-2 text-xs font-medium text-primary">
          Select a sector to see its breakdown
        </p>
        <p className="mt-1 max-w-[16rem] text-[11px] text-tertiary">
          Click a slice or a row in the allocation chart to split it by stock.
        </p>
      </div>
    );
  }

  const ranked = [...sector.holdings].sort(
    (a, b) => b.investment - a.investment,
  );
  const shades = sequentialShades(sectorColor(sector.sector), ranked.length);
  const totalInvestment = sector.totalInvestment;

  const data = ranked.map((holding, index) => ({
    name: holding.name,
    value: holding.investment,
    share: totalInvestment === 0 ? 0 : holding.investment / totalInvestment,
    color: shades[index],
    holding,
  }));

  return (
    <div className="flex h-full flex-col rounded-xl border border-border-subtle bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-xs font-semibold text-primary">
            {sector.sector} holdings
          </h2>
          <p className="text-[11px] text-tertiary">By amount invested</p>
        </div>

        <button
          type="button"
          onClick={onClear}
          className="shrink-0 rounded border border-border-subtle px-2 py-0.5 text-[11px] font-medium text-secondary transition-colors hover:text-primary"
        >
          Clear
        </button>
      </div>

      <div className="relative mt-2 h-[190px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={52}
              outerRadius={82}
              paddingAngle={2}
              isAnimationActive={false}
              onClick={(slice: { name?: string }) => {
                const entry = data.find((d) => d.name === slice.name);
                if (entry) {
                  onSelectHolding(entry.holding);
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              {data.map((entry) => (
                <Cell
                  key={entry.name}
                  fill={entry.color}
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

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] uppercase tracking-wide text-tertiary">
            Invested
          </span>
          <span className="tabular text-sm font-semibold text-primary">
            {formatCompactCurrency(totalInvestment)}
          </span>
        </div>
      </div>

      <ul className="mt-3 grid grid-cols-1 gap-0.5 sm:grid-cols-2">
        {data.map((entry) => (
          <li key={entry.holding.id}>
            <button
              type="button"
              onClick={() => onSelectHolding(entry.holding)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-hover"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color }}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-primary">
                {entry.name}
              </span>
              <span className="shrink-0 tabular text-[11px] text-tertiary">
                {formatPercent(entry.share)}
              </span>
              <span className="shrink-0">
                <GainLossValue
                  amount={entry.holding.gainLoss}
                  percent={entry.holding.gainLossPercent}
                  size="sm"
                  percentOnly
                />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
