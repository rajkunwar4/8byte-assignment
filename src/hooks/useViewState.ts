"use client";

/**
 * Holds the toolbar's filter, search, sort and layout state.
 *
 * The URL is the single source of truth, not a copy kept in sync with one.
 * That means a filtered view survives a reload and can be shared or bookmarked,
 * "our losers in Power" becomes a link, and the back button behaves the way
 * people expect after changing a filter.
 *
 * Because the URL lives outside React, it is read with `useSyncExternalStore`
 * rather than mirrored into `useState` from an effect. Keeping two copies would
 * mean reconciling them on every navigation; there is only one copy here.
 */

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  DEFAULT_VIEW,
  nextSortState,
  type SortColumn,
  type ViewState,
} from "@/lib/filters";

/**
 * Subscribers to our own `replaceState` calls.
 *
 * The History API deliberately does not fire `popstate` for programmatic
 * changes, so pushing an update has to notify React explicitly.
 */
const listeners = new Set<() => void>();

function notifyUrlChanged(): void {
  for (const listener of listeners) listener();
}

/** Subscribes to URL changes, ours and the browser's. */
function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("popstate", onChange);
  };
}

const getSnapshot = (): string => window.location.search;

/** The server has no URL to read, so it renders the unfiltered view. */
const getServerSnapshot = (): string => "";

/**
 * Reads the view state encoded in a query string.
 *
 * Unknown or malformed values fall back to the default rather than throwing —
 * the URL is user-editable, so it cannot be trusted to be well-formed.
 */
export function parseFromUrl(search: string): ViewState {
  const params = new URLSearchParams(search);
  const performance = params.get("filter");
  const direction = params.get("dir");

  return {
    performance:
      performance === "gainers" || performance === "losers"
        ? performance
        : "all",
    sector: params.get("sector") ?? "all",
    search: params.get("q") ?? "",
    sort: {
      column: (params.get("sort") as SortColumn | null) ?? null,
      direction: direction === "asc" || direction === "desc" ? direction : null,
    },
    // Flat is the default, so the parameter marks the *exception*. Reading it
    // the other way round would make a shared "grouped" link open flat.
    flat: params.get("layout") !== "grouped",
  };
}

/** Serialises the view state, omitting anything left at its default. */
export function toQueryString(view: ViewState): string {
  const params = new URLSearchParams();
  if (view.performance !== "all") params.set("filter", view.performance);
  if (view.sector !== "all") params.set("sector", view.sector);
  if (view.search.trim()) params.set("q", view.search.trim());
  if (view.sort.column && view.sort.direction) {
    params.set("sort", view.sort.column);
    params.set("dir", view.sort.direction);
  }
  if (!view.flat) params.set("layout", "grouped");

  const query = params.toString();
  return query ? `?${query}` : "";
}

/** Provides the current view state and the handlers the toolbar needs. */
export function useViewState() {
  const search = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const view = useMemo(() => parseFromUrl(search), [search]);

  /**
   * Writes a new view to the URL.
   *
   * `replaceState` rather than `pushState`: typing in the search box would
   * otherwise stack one history entry per keystroke.
   */
  const commit = useCallback((next: ViewState) => {
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${toQueryString(next)}`,
    );
    notifyUrlChanged();
  }, []);

  const updateView = useCallback(
    (patch: Partial<ViewState>) => {
      // Re-read rather than closing over `view`, so rapid successive updates
      // always build on the latest committed state.
      commit({ ...parseFromUrl(window.location.search), ...patch });
    },
    [commit],
  );

  const cycleSort = useCallback(
    (column: SortColumn) => {
      const current = parseFromUrl(window.location.search);
      commit({ ...current, sort: nextSortState(current.sort, column) });
    },
    [commit],
  );

  const resetView = useCallback(() => {
    // Layout is a display preference rather than a filter, so a "clear
    // filters" action leaves the user's grouping choice alone.
    const current = parseFromUrl(window.location.search);
    commit({ ...DEFAULT_VIEW, flat: current.flat });
  }, [commit]);

  return { view, updateView, cycleSort, resetView };
}
