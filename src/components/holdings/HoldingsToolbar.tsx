"use client";

/**
 * Filter, search and layout controls above the holdings table.
 *
 * Everything here operates on 26 rows already in memory, so each control is
 * instant: no refetch, no spinner. That is what makes aggressive filtering
 * feel worth using rather than something to avoid.
 */

import { SECTOR_ORDER } from "@/lib/data/holdings";
import type { PerformanceFilter, ViewState } from "@/lib/filters";

interface HoldingsToolbarProps {
  view: ViewState;
  onChange: (next: Partial<ViewState>) => void;
  onReset: () => void;
  /** Holdings per sector, for the dropdown's counts. */
  sectorCounts: Map<string, number>;
  /** How many rows survive the current filters, for the results summary. */
  visibleCount: number;
  totalCount: number;
  hasActiveFilters: boolean;
}

const PERFORMANCE_OPTIONS: Array<{ value: PerformanceFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "gainers", label: "Gainers" },
  { value: "losers", label: "Losers" },
];

/** Renders the toolbar. */
export function HoldingsToolbar({
  view,
  onChange,
  onReset,
  sectorCounts,
  visibleCount,
  totalCount,
  hasActiveFilters,
}: HoldingsToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Performance segmented control */}
      <div
        className="inline-flex rounded-lg border border-border-subtle bg-surface p-0.5"
        role="group"
        aria-label="Filter by performance"
      >
        {PERFORMANCE_OPTIONS.map((option) => {
          const isActive = view.performance === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange({ performance: option.value })}
              aria-pressed={isActive}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-accent-surface text-accent"
                  : "text-secondary hover:text-primary"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Sector select. A native <select> rather than a custom dropdown: it is
          keyboard accessible and behaves correctly on mobile for free. */}
      <label className="relative inline-flex items-center">
        <span className="sr-only">Filter by sector</span>
        <select
          value={view.sector}
          onChange={(event) => onChange({ sector: event.target.value })}
          className="appearance-none rounded-lg border border-border-subtle bg-surface py-1.5 pl-3 pr-8 text-xs font-medium text-secondary transition-colors hover:text-primary"
        >
          <option value="all">All sectors</option>
          {SECTOR_ORDER.map((sector) => (
            <option key={sector} value={sector}>
              {sector} ({sectorCounts.get(sector) ?? 0})
            </option>
          ))}
        </select>
        <span
          className="pointer-events-none absolute right-3 text-[9px] text-tertiary"
          aria-hidden="true"
        >
          ▼
        </span>
      </label>

      {/* Search */}
      <div className="relative min-w-[13rem] flex-1">
        <label className="sr-only" htmlFor="holdings-search">
          Search holdings
        </label>
        <input
          id="holdings-search"
          type="search"
          value={view.search}
          onChange={(event) => onChange({ search: event.target.value })}
          placeholder="Search company or code…"
          className="w-full rounded-lg border border-border-subtle bg-surface py-1.5 pl-8 pr-3 text-xs text-primary placeholder:text-tertiary"
        />
        <span
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-tertiary"
          aria-hidden="true"
        >
          <SearchIcon />
        </span>
      </div>

      {/* Grouping toggle. Sorting within sectors cannot rank the portfolio as a
          whole, so this is how the user gets a true overall ranking. */}
      <button
        type="button"
        onClick={() => onChange({ flat: !view.flat })}
        aria-pressed={view.flat}
        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
          view.flat
            ? "border-accent bg-accent-surface text-accent"
            : "border-border-subtle bg-surface text-secondary hover:text-primary"
        }`}
        title={
          view.flat
            ? "Showing one ranked list — click to group by sector"
            : "Showing sector groups — click for a single ranked list"
        }
      >
        {view.flat ? "Flat list" : "By sector"}
      </button>

      <div className="ml-auto flex items-center gap-2 text-xs text-tertiary">
        <span aria-live="polite">
          {visibleCount === totalCount
            ? `${totalCount} holdings`
            : `${visibleCount} of ${totalCount}`}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="rounded border border-border-subtle px-2 py-1 font-medium text-secondary transition-colors hover:text-primary"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
