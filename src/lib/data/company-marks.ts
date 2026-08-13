/**
 * Visual identity for each holding: a monogram tile everywhere, plus a real
 * wordmark for the eight companies that have one.
 *
 * The table does not use the real logos. Only eight were obtainable, and every
 * one is a wordmark with an aspect ratio between 1.09:1 and 7.35:1. Scaled into
 * the 34px square cell a data table needs, a 7:1 wordmark is about four pixels
 * tall. Monograms stay crisp at any size and keep the column consistent, so the
 * wordmarks live in the detail panel where there is room for them.
 *
 * See public/logos/CREDITS.md for provenance.
 */

import { HOLDINGS } from "@/lib/data/holdings";

/**
 * Holdings with a real wordmark on disk, keyed by holding id.
 *
 * Adding a logo later is a one-line change here plus the file itself.
 */
const WORDMARK_LOGOS: Record<string, string> = {
  "hdfc-bank": "/logos/hdfc-bank.svg",
  "bajaj-finance": "/logos/bajaj-finance.svg",
  "lti-mindtree": "/logos/lti-mindtree.svg",
  dmart: "/logos/dmart.svg",
  "tata-consumer": "/logos/tata-consumer.svg",
  "tata-power": "/logos/tata-power.svg",
  pidilite: "/logos/pidilite.svg",
  suzlon: "/logos/suzlon.svg",
};

/**
 * Monogram palette, one entry per sector.
 *
 * Colouring by sector rather than per company turns the icon column into a
 * scannable key, and keeps the tints distinguishable in a way 26 arbitrary
 * colours would not. Light background, much darker foreground, so the initials
 * stay legible in either theme.
 */
const SECTOR_TINTS: Record<string, { background: string; foreground: string }> = {
  Financials: { background: "#E0F2FE", foreground: "#0369A1" },
  Technology: { background: "#EDE9FE", foreground: "#6D28D9" },
  Consumer: { background: "#FEF3C7", foreground: "#B45309" },
  Power: { background: "#FFE4E6", foreground: "#BE123C" },
  Pipes: { background: "#CCFBF1", foreground: "#0F766E" },
  Others: { background: "#E2E8F0", foreground: "#475569" },
};

/** Fallback tint for a sector not listed above. */
const DEFAULT_TINT = { background: "#E2E8F0", foreground: "#475569" };

/** Everything needed to render a company's mark. */
export interface CompanyMark {
  /** One or two letters shown in the monogram tile. */
  initials: string;
  background: string;
  foreground: string;
  /** Path to a real wordmark SVG, or null when none is available. */
  wordmark: string | null;
}

/**
 * Derives initials from a company name.
 *
 * Two letters from the first two words where possible: "Tata Power" gives
 * "TP", which is far more recognisable than "TA". Single-word names fall back
 * to their first two characters.
 */
export function toInitials(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9\s-]/g, "")
    .split(/[\s-]+/)
    .filter(Boolean);

  if (words.length === 0) {
    return "?";
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** Builds the mark for one holding. */
export function getCompanyMark(
  holdingId: string,
  name: string,
  sector: string,
): CompanyMark {
  const tint = SECTOR_TINTS[sector] ?? DEFAULT_TINT;

  return {
    initials: toInitials(name),
    background: tint.background,
    foreground: tint.foreground,
    wordmark: WORDMARK_LOGOS[holdingId] ?? null,
  };
}

/**
 * Every mark, precomputed and keyed by holding id.
 *
 * The holdings list is static, so this is built once at module load rather than
 * recomputed on each of the 26 rows during every 15-second re-render.
 */
export const COMPANY_MARKS: Record<string, CompanyMark> = Object.fromEntries(
  HOLDINGS.map((holding) => [
    holding.id,
    getCompanyMark(holding.id, holding.name, holding.sector),
  ]),
);
