/**
 * A small price-trend line for one table row.
 *
 * Hand-drawn as an inline SVG polyline rather than using Recharts. At 26 rows
 * re-rendering every 15 seconds, a full charting library per row would be
 * significant overhead for what is ultimately one `<polyline>`, and this
 * version has no responsive-container measurement to go wrong.
 */

const WIDTH = 88;
const HEIGHT = 26;
/** Keeps the stroke from being clipped at the extremes of the range. */
const PADDING = 3;

interface SparklineProps {
  /** Closing prices, oldest first. */
  points: number[];
  /** True while the series is still being fetched. */
  loading?: boolean;
}

/**
 * Renders the trend line, coloured by its overall direction.
 *
 * Direction is measured first-to-last across the window rather than on the last
 * tick, so the colour describes the period the line actually shows.
 */
export function Sparkline({ points, loading = false }: SparklineProps) {
  // The row reserves this space in every state so the table never reflows when
  // the series arrives after first paint.
  if (loading) {
    return (
      <span
        className="inline-block animate-pulse rounded bg-surface-muted"
        style={{ width: WIDTH, height: HEIGHT }}
        aria-hidden="true"
      />
    );
  }

  if (points.length < 2) {
    return (
      <span
        className="inline-block text-tertiary"
        style={{ width: WIDTH, height: HEIGHT }}
        title="No recent price history available"
      >
        —
      </span>
    );
  }

  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min;

  const stepX = (WIDTH - PADDING * 2) / (points.length - 1);
  const usableHeight = HEIGHT - PADDING * 2;

  const coordinates = points.map((price, index) => {
    const x = PADDING + index * stepX;
    // A flat series has no range to scale against, so pin it to the middle
    // rather than dividing by zero.
    const normalised = range === 0 ? 0.5 : (price - min) / range;
    // SVG y grows downward, so invert: the highest price sits at the top.
    const y = PADDING + (1 - normalised) * usableHeight;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const isUp = points[points.length - 1] >= points[0];
  const stroke = isUp ? "var(--gain)" : "var(--loss)";
  const changePercent =
    points[0] === 0 ? 0 : ((points.at(-1)! - points[0]) / points[0]) * 100;

  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="fade-in overflow-visible align-middle"
      role="img"
      aria-label={`Five-day trend: ${changePercent >= 0 ? "up" : "down"} ${Math.abs(changePercent).toFixed(1)} percent`}
    >
      <polyline
        points={coordinates.join(" ")}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {/* A dot on the latest value anchors the eye to "where it is now". */}
      <circle
        cx={coordinates[coordinates.length - 1].split(",")[0]}
        cy={coordinates[coordinates.length - 1].split(",")[1]}
        r="1.8"
        fill={stroke}
      />
    </svg>
  );
}
