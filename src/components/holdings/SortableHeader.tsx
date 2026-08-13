/**
 * A column header that sorts on click.
 *
 * Cycles none → ascending → descending → none, so the user can always return to
 * the spreadsheet's original ordering without reloading the page. The current
 * state is carried in `aria-sort` as well as the arrow, so assistive technology
 * reports the same thing the arrow shows.
 */

"use client";

import type { SortColumn, SortState } from "@/lib/filters";

interface SortableHeaderProps {
  label: string;
  column: SortColumn;
  sort: SortState;
  onSort: (column: SortColumn) => void;
  align?: "left" | "right";
}

/** Renders a sortable column header. */
export function SortableHeader({
  label,
  column,
  sort,
  onSort,
  align = "right",
}: SortableHeaderProps) {
  const isActive = sort.column === column;
  const direction = isActive ? sort.direction : null;

  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      className={`group inline-flex w-full items-center gap-1 whitespace-nowrap rounded transition-colors hover:text-primary ${
        align === "right" ? "justify-end" : "justify-start"
      } ${isActive ? "text-primary" : "text-secondary"}`}
      title={`Sort by ${label}`}
    >
      {label}
      <SortArrow direction={direction} />
    </button>
  );
}

/**
 * The arrow beside a header label.
 *
 * An inactive column shows a faint double chevron that strengthens on hover, so
 * it is discoverable that the column is sortable at all: without 11 dark
 * arrows competing for attention across the header row.
 */
function SortArrow({ direction }: { direction: "asc" | "desc" | null }) {
  if (direction === null) {
    return (
      <span
        className="text-[9px] leading-none text-tertiary opacity-0 transition-opacity group-hover:opacity-100"
        aria-hidden="true"
      >
        ⇅
      </span>
    );
  }

  return (
    <span className="text-[9px] leading-none text-accent" aria-hidden="true">
      {direction === "asc" ? "▲" : "▼"}
    </span>
  );
}

/** Maps a sort state to the `aria-sort` value for the containing `<th>`. */
export function ariaSortFor(
  sort: SortState,
  column: SortColumn,
): "ascending" | "descending" | "none" {
  if (sort.column !== column || sort.direction === null) {
    return "none";
  }
  return sort.direction === "asc" ? "ascending" : "descending";
}
