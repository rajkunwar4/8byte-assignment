"use client";

/**
 * Keyboard-first global search.
 *
 * ⌘K (Ctrl+K elsewhere) opens it from anywhere. Typing searches sectors,
 * holdings and view actions at once, so "pow" offers both the Power sector as
 * a filter and the four stocks inside it. Enter opens a holding's detail panel
 * or applies a sector filter.
 *
 * Scanning 26 rows for one company is slower than typing three letters.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CompanyMark } from "@/components/holdings/CompanyMark";
import { matchesSearch, matchingSectors } from "@/lib/filters";
import { formatPrice } from "@/lib/format";
import type { EnrichedHolding, SectorGroup } from "@/lib/types";

/** A non-holding action offered in the palette. */
export interface PaletteAction {
  id: string;
  label: string;
  hint: string;
  run: () => void;
}

interface CommandPaletteProps {
  holdings: EnrichedHolding[];
  /** Unfiltered sectors, offered as jump-targets. */
  sectors: SectorGroup[];
  actions: PaletteAction[];
  onSelectHolding: (holding: EnrichedHolding) => void;
  onSelectSector: (sector: string) => void;
}

/** Cap on holdings listed, so the palette never becomes a scroll marathon. */
const MAX_RESULTS = 6;

/** A section heading inside the results list. */
function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <li
      className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-tertiary"
      aria-hidden="true"
    >
      {children}
    </li>
  );
}

/** Renders the command palette and owns its keyboard shortcuts. */
export function CommandPalette({
  holdings,
  sectors,
  actions,
  onSelectHolding,
  onSelectSector,
}: CommandPaletteProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = useCallback(() => {
    setIsOpen(false);
    setQuery("");
    setActiveIndex(0);
  }, []);

  // Global shortcuts. Registered once and left alone: this listener is the
  // external system, so an effect is the right home for it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isPaletteKey =
        event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";

      if (isPaletteKey) {
        event.preventDefault();
        setIsOpen((open) => !open);
        return;
      }
      // "/" is a common shortcut to focus search, but must not hijack the key
      // while the user is already typing into a field.
      if (event.key === "/" && !isTyping) {
        event.preventDefault();
        setIsOpen(true);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  const sectorMatches = useMemo(
    () => matchingSectors(sectors, query),
    [sectors, query],
  );

  const holdingMatches = useMemo(
    () =>
      holdings
        .filter((holding) => matchesSearch(holding, query))
        .slice(0, MAX_RESULTS),
    [holdings, query],
  );

  // Actions are hidden once the user starts typing a company name, so results
  // stay focused on what they are searching for.
  const actionMatches = useMemo(
    () =>
      query.trim()
        ? actions.filter((action) =>
            action.label.toLowerCase().includes(query.trim().toLowerCase()),
          )
        : actions,
    [actions, query],
  );

  // One flat list behind three visual groups, so arrow keys move continuously
  // from sectors through holdings into actions.
  const itemCount =
    sectorMatches.length + holdingMatches.length + actionMatches.length;
  const selectedIndex = Math.min(activeIndex, Math.max(0, itemCount - 1));

  const runIndex = (index: number) => {
    if (index < sectorMatches.length) {
      onSelectSector(sectorMatches[index].sector);
    } else if (index < sectorMatches.length + holdingMatches.length) {
      onSelectHolding(holdingMatches[index - sectorMatches.length]);
    } else {
      actionMatches[index - sectorMatches.length - holdingMatches.length]?.run();
    }
    close();
  };

  if (!isOpen) {
    return null;
  }

  /** Shared styling for a result row at a given flat index. */
  const rowClass = (index: number) =>
    `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
      index === selectedIndex ? "bg-surface-hover" : ""
    }`;

  return (
    <>
      <div
        className="fixed inset-0 z-[60] bg-black/30"
        onClick={close}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search holdings and actions"
        className="fade-in fixed left-1/2 top-[15vh] z-[70] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-2xl"
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
            if (event.key === "Enter") {
              event.preventDefault();
              runIndex(selectedIndex);
            }
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActiveIndex((index) => Math.min(index + 1, itemCount - 1));
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((index) => Math.max(index - 1, 0));
            }
          }}
          placeholder="Search holdings, sectors, or jump to an action…"
          className="w-full border-b border-border-subtle bg-transparent px-4 py-3 text-sm text-primary outline-none placeholder:text-tertiary"
          aria-label="Search"
        />

        <ul className="max-h-[22rem] overflow-y-auto p-1.5">
          {itemCount === 0 && (
            <li className="px-3 py-6 text-center text-xs text-tertiary">
              Nothing matches “{query}”
            </li>
          )}

          {sectorMatches.length > 0 && <GroupLabel>Sectors</GroupLabel>}
          {sectorMatches.map((match, index) => (
            <li key={match.sector}>
              <button
                type="button"
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => runIndex(index)}
                className={rowClass(index)}
              >
                <span
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-[10px] font-semibold text-secondary"
                  aria-hidden="true"
                >
                  {match.sector.slice(0, 2).toUpperCase()}
                </span>
                <span className="flex-1 text-sm text-primary">
                  {match.sector}
                </span>
                <span className="shrink-0 text-[11px] text-tertiary">
                  {match.holdingCount} holdings
                </span>
              </button>
            </li>
          ))}

          {holdingMatches.length > 0 && <GroupLabel>Holdings</GroupLabel>}
          {holdingMatches.map((holding, offset) => {
            const index = sectorMatches.length + offset;
            return (
              <li key={holding.id}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => runIndex(index)}
                  className={rowClass(index)}
                >
                  <CompanyMark
                    holdingId={holding.id}
                    name={holding.name}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-primary">
                      {holding.name}
                    </span>
                    <span className="block font-mono text-[11px] text-tertiary">
                      {holding.exchangeCode} · {holding.sector}
                    </span>
                  </span>
                  <span className="tabular shrink-0 text-xs text-secondary">
                    {formatPrice(holding.quote.currentPrice)}
                  </span>
                </button>
              </li>
            );
          })}

          {actionMatches.length > 0 && <GroupLabel>Actions</GroupLabel>}
          {actionMatches.map((action, offset) => {
            const index = sectorMatches.length + holdingMatches.length + offset;
            return (
              <li key={action.id}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => runIndex(index)}
                  className={`${rowClass(index)} justify-between`}
                >
                  <span className="text-sm text-primary">{action.label}</span>
                  <span className="text-[11px] text-tertiary">{action.hint}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-3 border-t border-border-subtle px-3 py-2 text-[10px] text-tertiary">
          <span>↑↓ navigate</span>
          <span>↵ select</span>
          <span>esc close</span>
        </div>
      </div>
    </>
  );
}
