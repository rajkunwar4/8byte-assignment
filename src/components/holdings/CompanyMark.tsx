/**
 * A company's monogram tile, with an optional performance medal.
 *
 * Every holding gets the same square tile at the same size, tinted by sector.
 * That consistency is the point: it turns the leftmost column into a scannable
 * colour key, and it stays legible at 34px in a way the available wordmark
 * logos do not. See `lib/data/company-marks.ts` for why real logos are used in
 * the detail panel instead of here.
 */

import { COMPANY_MARKS } from "@/lib/data/company-marks";
import type { MedalRank } from "@/lib/analytics";

/** Visual treatment per medal rank. */
const MEDALS: Record<MedalRank, { emoji: string; label: string }> = {
  1: { emoji: "🥇", label: "Best performer" },
  2: { emoji: "🥈", label: "2nd best performer" },
  3: { emoji: "🥉", label: "3rd best performer" },
};

interface CompanyMarkProps {
  holdingId: string;
  name: string;
  /** Medal rank if this holding is a top-three performer. */
  medal?: MedalRank;
  size?: "sm" | "md";
}

/** Renders the sector-tinted monogram tile. */
export function CompanyMark({
  holdingId,
  name,
  medal,
  size = "md",
}: CompanyMarkProps) {
  const mark = COMPANY_MARKS[holdingId];
  const dimension = size === "sm" ? "h-7 w-7 text-[10px]" : "h-[34px] w-[34px] text-xs";

  if (!mark) {
    return null;
  }

  return (
    <span className="relative inline-flex shrink-0">
      <span
        className={`inline-flex items-center justify-center rounded-lg font-semibold tracking-tight ${dimension}`}
        style={{ backgroundColor: mark.background, color: mark.foreground }}
        // The company name is already in the adjacent cell, so the tile is
        // decorative to a screen reader rather than a second announcement.
        aria-hidden="true"
      >
        {mark.initials}
      </span>

      {medal && (
        // Sits in its own ringed chip rather than floating loose on the tile:
        // a bare 13px emoji on a coloured background reads as a smudge, and the
        // surface-coloured ring separates it cleanly at any tile tint.
        <span
          className="absolute -right-2 -top-2 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-surface text-[11px] leading-none ring-1 ring-border-subtle"
          title={`${MEDALS[medal].label} — ${name}`}
          role="img"
          aria-label={MEDALS[medal].label}
        >
          {MEDALS[medal].emoji}
        </span>
      )}
    </span>
  );
}

/**
 * The real wordmark logo, where one exists.
 *
 * Used in the holding detail panel, which has the horizontal room these marks
 * need: they range from 1.09:1 to 7.35:1, so they are given their natural
 * aspect ratio inside a fixed height rather than being forced into a square.
 */
export function CompanyWordmark({
  holdingId,
  name,
}: {
  holdingId: string;
  name: string;
}) {
  const wordmark = COMPANY_MARKS[holdingId]?.wordmark;
  if (!wordmark) {
    return null;
  }

  return (
    // A plain <img> rather than next/image: these are small local SVGs, so
    // there is nothing for the optimiser to do, and SVGs are served as-is.
    // The white chip keeps brand colours legible in dark mode, where several
    // of these dark-ink wordmarks would otherwise disappear.
    <span className="inline-flex items-center rounded-md bg-white px-2 py-1.5 ring-1 ring-border-subtle">
      {/* eslint-disable-next-line @next/next/no-img-element --
          next/image does not optimise SVG, and these are local vector files of
          2–19KB. Routing them through the optimiser would add a request and a
          cache entry for no size or quality benefit. */}
      <img
        src={wordmark}
        alt={`${name} logo`}
        className="h-5 w-auto max-w-[132px] object-contain"
        // Deliberately not lazy. With `w-auto` the element measures zero wide
        // until the file loads, so the lazy loader never considers it visible
        // and it never loads at all. Only one wordmark is ever on screen, so
        // there is nothing to defer anyway.
        height={20}
      />
    </span>
  );
}
