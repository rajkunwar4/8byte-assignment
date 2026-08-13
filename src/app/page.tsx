"use client";

/**
 * The dashboard.
 *
 * A client component because the whole point is live updates: `usePortfolio`
 * owns the SSE subscription and the polling fallback, and everything below
 * renders whatever it last delivered.
 *
 * Note what this page does *not* do: it never talks to Yahoo or Google
 * directly. All scraping happens server-side behind /api, so the browser makes
 * same-origin requests only and the upstream sources stay off the client.
 */

import { useMemo, useState } from "react";
import {
  CommandPalette,
  type PaletteAction,
} from "@/components/common/CommandPalette";
import { MarketStatusPill } from "@/components/common/MarketStatusPill";
import { SummaryCards } from "@/components/common/SummaryCards";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { HoldingDetail } from "@/components/holdings/HoldingDetail";
import { HoldingsToolbar } from "@/components/holdings/HoldingsToolbar";
import { PortfolioTable } from "@/components/holdings/PortfolioTable";
import { SectorAllocationChart } from "@/components/holdings/SectorAllocationChart";
import { SectorHoldingsChart } from "@/components/holdings/SectorHoldingsChart";
import { usePortfolio } from "@/hooks/usePortfolio";
import { usePriceFlash } from "@/hooks/usePriceFlash";
import { useSparklines } from "@/hooks/useSparklines";
import { useTheme } from "@/hooks/useTheme";
import { useViewState } from "@/hooks/useViewState";
import { rankTopPerformers } from "@/lib/analytics";
import {
  applyView,
  countBySector,
  flattenSectors,
  hasActiveFilters,
} from "@/lib/filters";
import { formatClockTime } from "@/lib/format";
import { calculateTotals } from "@/lib/portfolio";
import type { EnrichedHolding } from "@/lib/types";

export default function DashboardPage() {
  const { portfolio, isLoading, error, transport, refresh } = usePortfolio();
  const { series: sparklines, isLoading: sparklinesLoading } = useSparklines();
  const { view, updateView, cycleSort, resetView } = useViewState();
  const { toggleTheme } = useTheme();

  const [selected, setSelected] = useState<EnrichedHolding | null>(null);

  const allSectors = useMemo(() => portfolio?.sectors ?? [], [portfolio]);
  const allHoldings = useMemo(
    () => allSectors.flatMap((sector) => sector.holdings),
    [allSectors],
  );

  // Drives the right-hand breakdown chart. Looked up from the unfiltered
  // sectors, same as the donut beside it, so it always shows that sector's
  // complete picture regardless of any other active toolbar filter.
  const activeSectorGroup = useMemo(
    () => allSectors.find((sector) => sector.sector === view.sector) ?? null,
    [allSectors, view.sector],
  );

  // Filtering and sorting run over 26 rows already in memory, so they are
  // instant and need no refetch.
  const visibleSectors = useMemo(
    () => applyView(allSectors, view),
    [allSectors, view],
  );
  const flatHoldings = useMemo(
    () => flattenSectors(visibleSectors, view.sort),
    [visibleSectors, view.sort],
  );

  // Headline figures describe what is on screen, so they always agree with the
  // rows beneath them. `SummaryCards` labels the filtered state explicitly.
  const visibleTotals = useMemo(
    () => calculateTotals(visibleSectors),
    [visibleSectors],
  );

  // Medals rank the whole portfolio, not the filtered subset: otherwise
  // filtering to a single sector would crown a new "best performer".
  const medals = useMemo(() => rankTopPerformers(allHoldings), [allHoldings]);
  const flashes = usePriceFlash(allHoldings);

  const columnContext = useMemo(
    () => ({ sparklines, sparklinesLoading, medals, flashes }),
    [sparklines, sparklinesLoading, medals, flashes],
  );

  const paletteActions: PaletteAction[] = useMemo(
    () => [
      {
        id: "gainers",
        label: "Show gainers only",
        hint: "filter",
        run: () => updateView({ performance: "gainers" }),
      },
      {
        id: "losers",
        label: "Show losers only",
        hint: "filter",
        run: () => updateView({ performance: "losers" }),
      },
      {
        id: "flat",
        label: "Toggle sector grouping",
        hint: "layout",
        run: () => updateView({ flat: !view.flat }),
      },
      { id: "theme", label: "Toggle theme", hint: "display", run: toggleTheme },
      { id: "clear", label: "Clear all filters", hint: "reset", run: resetView },
    ],
    [updateView, resetView, toggleTheme, view.flat],
  );

  const isFiltered = hasActiveFilters(view);

  // `min-w-0` on the wrapper matters: <body> is a flex column, so without it
  // this element takes its min-content width from the wide table inside, and
  // the whole page scrolls sideways instead of the table scrolling within its
  // own container.
  return (
    <div className="min-w-0 flex-1">
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/85 backdrop-blur">
        <div className="mx-auto flex max-w-[92rem] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <div className="mr-auto">
            <h1 className="text-base font-semibold tracking-tight text-primary">
              Portfolio
            </h1>
            <p className="text-[11px] text-tertiary">
              {allHoldings.length} holdings · {allSectors.length} sectors
            </p>
          </div>

          {portfolio && <MarketStatusPill status={portfolio.market} />}

          {/* Discoverability for the palette: most users will never guess a
              shortcut exists unless the interface mentions it. */}
          <kbd className="hidden items-center gap-1 rounded-lg border border-border-subtle bg-surface px-2 py-1.5 text-[11px] text-tertiary sm:inline-flex">
            <span className="text-sm leading-none">⌘</span>K
          </kbd>

          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto min-w-0 max-w-[92rem] space-y-4 p-4 sm:p-6">
        {isLoading && !portfolio && <LoadingState />}

        {!isLoading && !portfolio && error && (
          <ErrorState message={error} onRetry={refresh} />
        )}

        {portfolio && (
          <>
            <SummaryCards
              totals={visibleTotals}
              portfolioTotals={portfolio.totals}
              visibleCount={flatHoldings.length}
              totalCount={allHoldings.length}
              isFiltered={isFiltered}
            />

            {/* A master-detail pair: the donut on the left is the overview and
                doubles as a filter control; picking a sector there populates
                the breakdown on the right. Equal-height grid cells, so an
                empty right panel doesn't look like a mistake. */}
            <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
              <SectorAllocationChart
                sectors={allSectors}
                totals={portfolio.totals}
                activeSector={view.sector}
                onSelectSector={(sector) => updateView({ sector })}
              />
              <SectorHoldingsChart
                sector={activeSectorGroup}
                onClear={() => updateView({ sector: "all" })}
                onSelectHolding={setSelected}
              />
            </section>

            <HoldingsToolbar
              view={view}
              onChange={updateView}
              onReset={resetView}
              sectorCounts={countBySector(allSectors)}
              visibleCount={flatHoldings.length}
              totalCount={allHoldings.length}
              hasActiveFilters={isFiltered}
            />

            {flatHoldings.length === 0 ? (
              <EmptyState onReset={resetView} />
            ) : (
              <PortfolioTable
                sectors={visibleSectors}
                flatHoldings={flatHoldings}
                flat={view.flat}
                sort={view.sort}
                onSort={cycleSort}
                onSelect={setSelected}
                columnContext={columnContext}
              />
            )}

            <FooterNote
              updatedAt={portfolio.updatedAt}
              failedQuotes={portfolio.failedQuotes}
              transport={transport}
              error={error}
              onRefresh={refresh}
            />
          </>
        )}
      </main>

      <HoldingDetail
        holding={selected}
        sparkline={selected ? sparklines[selected.id] : undefined}
        onClose={() => setSelected(null)}
      />

      <CommandPalette
        holdings={allHoldings}
        sectors={allSectors}
        actions={paletteActions}
        onSelectHolding={setSelected}
        onSelectSector={(sector) => updateView({ sector })}
      />
    </div>
  );
}

/** Freshness, data-quality warnings and the unofficial-source disclaimer. */
function FooterNote({
  updatedAt,
  failedQuotes,
  transport,
  error,
  onRefresh,
}: {
  updatedAt: string;
  failedQuotes: number;
  transport: "stream" | "polling";
  error: string | null;
  onRefresh: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-[11px] text-tertiary">
      <span>
        Updated {formatClockTime(updatedAt)} ·{" "}
        {transport === "stream" ? "live stream" : "polling every 15s"}
      </span>

      {failedQuotes > 0 && (
        <span className="text-warning">
          {failedQuotes} price{failedQuotes === 1 ? "" : "s"} unavailable —
          totals exclude them
        </span>
      )}

      {error && (
        <span className="text-warning">
          Last refresh failed ({error}); showing previous data
        </span>
      )}

      <button
        type="button"
        onClick={onRefresh}
        className="rounded border border-border-subtle px-2 py-0.5 font-medium text-secondary transition-colors hover:text-primary"
      >
        Refresh now
      </button>

      <span className="ml-auto">
        Prices via Yahoo Finance · fundamentals via Google Finance · unofficial
        sources, for illustration only
      </span>
    </div>
  );
}

/** Placeholder shown only during the very first load. */
function LoadingState() {
  return (
    <div className="space-y-3" role="status" aria-live="polite">
      <p className="text-sm text-secondary">
        Fetching live prices and fundamentals…
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="h-24 animate-pulse rounded-xl bg-surface-muted"
          />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-xl bg-surface-muted" />
    </div>
  );
}

/** Shown when filters exclude everything, with a way back. */
function EmptyState({ onReset }: { onReset: () => void }) {
  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-10 text-center">
      <p className="text-sm font-medium text-primary">No holdings match</p>
      <p className="mt-1 text-xs text-tertiary">
        Try a different sector, or clear the filters to see all 26 holdings.
      </p>
      <button
        type="button"
        onClick={onReset}
        className="mt-3 rounded-lg border border-border-subtle px-3 py-1.5 text-xs font-medium text-secondary transition-colors hover:text-primary"
      >
        Clear filters
      </button>
    </div>
  );
}

/** Shown when the first load failed and there is nothing to display. */
function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="rounded-xl border border-loss-border bg-loss-surface p-6">
      <h2 className="text-sm font-semibold text-loss">
        Could not load portfolio data
      </h2>
      <p className="mt-1 text-xs text-loss">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 rounded-lg bg-loss px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
      >
        Try again
      </button>
    </div>
  );
}
