/**
 * Colour system shared by the two sector charts: one fixed categorical hue per
 * sector, plus sequential shades of that hue for ranking a single sector's
 * holdings once it is drilled into.
 *
 * Kept in `lib/` rather than inside a component because both
 * `SectorAllocationChart` (the categorical hues) and `SectorHoldingsChart`
 * (the sequential shades) need the same sector → hue mapping: a holding
 * should read as "Technology" by colour in both places.
 *
 * These are plain hex chart fills, not CSS variables. Like the rest of the
 * chart, they stay the same hex in light and dark mode; only the separating
 * ring drawn around each mark uses a theme token (`var(--surface)`).
 */

/**
 * Categorical palette, aligned with the monogram tints in
 * `lib/data/company-marks.ts` so a sector reads the same colour everywhere.
 *
 * Deliberately not red/green, so it is never confused with the gain/loss
 * encoding used throughout the rest of the interface.
 */
export const SECTOR_COLOURS: Record<string, string> = {
  Financials: "#0EA5E9",
  Technology: "#8B5CF6",
  Consumer: "#F59E0B",
  Power: "#F43F5E",
  Pipes: "#14B8A6",
  Others: "#64748B",
};

export const FALLBACK_COLOUR = "#94A3B8";

/** The categorical hue for one sector. */
export function sectorColor(sector: string): string {
  return SECTOR_COLOURS[sector] ?? FALLBACK_COLOUR;
}

function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) {
    return [0, 0, l];
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  switch (max) {
    case r:
      h = (g - b) / d + (g < b ? 6 : 0);
      break;
    case g:
      h = (b - r) / d + 2;
      break;
    default:
      h = (r - g) / d + 4;
  }
  return [h * 60, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let [r, g, b] = [0, 0, 0];
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * `count` shades of `baseHex`, darkest (largest) first: for ranking a
 * sector's holdings by size while every bar still reads as that sector's hue.
 *
 * Only lightness varies; hue and saturation hold, so the ramp reads as one
 * colour family rather than unrelated swatches. Bounded to 38–70% lightness
 * so even the lightest step still shows up on both the light and dark surface.
 */
export function sequentialShades(baseHex: string, count: number): string[] {
  if (count <= 1) {
    return [baseHex];
  }

  const [h, s] = hexToHsl(baseHex);
  const minLightness = 0.38;
  const maxLightness = 0.7;

  return Array.from({ length: count }, (_, index) =>
    hslToHex(
      h,
      s,
      minLightness + (index / (count - 1)) * (maxLightness - minLightness),
    ),
  );
}
