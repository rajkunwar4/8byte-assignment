"use client";

/**
 * A side panel with everything known about one holding.
 *
 * This is where the decision-support data lives: the 52-week position, the
 * day's range, volume against its own average: because it needs room to be
 * read properly and would overwhelm the table if inlined across 26 rows.
 *
 * It is also the only place the real company wordmarks appear. They range from
 * 1.09:1 to 7.35:1 in aspect ratio, so they need horizontal space; squeezed
 * into a table cell they would be an illegible smudge.
 */

import { useEffect } from "react";
import { CompanyWordmark } from "@/components/holdings/CompanyMark";
import { GainLossValue } from "@/components/common/GainLossValue";
import { Sparkline } from "@/components/holdings/Sparkline";
import { fiftyTwoWeekPosition } from "@/lib/analytics";
import {
  EMPTY_VALUE,
  formatCompactCurrency,
  formatCurrency,
  formatNumber,
  formatPercent,
  formatPrice,
} from "@/lib/format";
import type { EnrichedHolding, Sparkline as SparklineData } from "@/lib/types";

interface HoldingDetailProps {
  holding: EnrichedHolding | null;
  sparkline: SparklineData | undefined;
  onClose: () => void;
}

/** Renders the detail panel for the selected holding. */
export function HoldingDetail({
  holding,
  sparkline,
  onClose,
}: HoldingDetailProps) {
  // Escape should dismiss any overlay: expected behaviour, and the fastest way
  // out for keyboard users.
  useEffect(() => {
    if (!holding) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [holding, onClose]);

  if (!holding) {
    return null;
  }

  const position = fiftyTwoWeekPosition(holding);
  const { quote, fundamentals } = holding;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/25"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${holding.name} details`}
        className="fade-in fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-border-subtle bg-surface"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border-subtle p-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-primary">
              {holding.name}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-tertiary">
              {holding.exchangeCode} · {holding.exchange} · {holding.sector}
            </p>
            <div className="mt-2">
              <CompanyWordmark holdingId={holding.id} name={holding.name} />
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-border-subtle px-2 py-1 text-xs text-secondary transition-colors hover:text-primary"
            aria-label="Close details"
          >
            Esc
          </button>
        </header>

        <div className="space-y-5 p-4">
          <section className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-tertiary">
                Current price
              </p>
              <p className="tabular text-2xl font-semibold text-primary">
                {formatPrice(quote.currentPrice)}
              </p>
              <div className="mt-1">
                <GainLossValue
                  amount={holding.gainLoss}
                  percent={holding.gainLossPercent}
                  size="sm"
                />
              </div>
            </div>
            <Sparkline points={sparkline?.points ?? []} />
          </section>

          {position !== null && (
            <FiftyTwoWeekBar
              position={position}
              low={quote.fiftyTwoWeekLow}
              high={quote.fiftyTwoWeekHigh}
            />
          )}

          <Section title="Your position">
            <Row label="Quantity" value={holding.quantity.toLocaleString("en-IN")} />
            <Row label="Average cost" value={formatPrice(holding.purchasePrice)} />
            <Row label="Invested" value={formatCurrency(holding.investment)} />
            <Row label="Present value" value={formatCurrency(holding.presentValue)} />
            <Row
              label="Portfolio weight"
              value={formatPercent(holding.portfolioShare)}
            />
          </Section>

          <Section title="Today">
            <Row label="Previous close" value={formatPrice(quote.previousClose)} />
            <Row
              label="Day range"
              value={
                quote.dayLow !== null && quote.dayHigh !== null
                  ? `${formatPrice(quote.dayLow)} – ${formatPrice(quote.dayHigh)}`
                  : EMPTY_VALUE
              }
            />
            <Row label="Volume" value={formatVolume(quote.volume)} />
            <Row
              label="vs 3-month average"
              value={formatVolumeRatio(quote.volume, quote.averageVolume3Month)}
            />
          </Section>

          <Section title="Fundamentals">
            <Row label="P/E ratio" value={formatNumber(fundamentals.peRatio)} />
            <Row
              label="EPS (TTM)"
              value={formatPrice(fundamentals.earningsPerShare)}
            />
            <Row
              label="Last report"
              value={fundamentals.lastReportDate ?? EMPTY_VALUE}
            />
            <Row label="Market cap" value={formatCompactCurrency(quote.marketCap)} />
          </Section>
        </div>
      </aside>
    </>
  );
}

/**
 * A bar showing where the price sits in its 52-week range.
 *
 * The fastest available read on whether a stock is near its high or its low,
 * which is context the raw price alone cannot give.
 */
function FiftyTwoWeekBar({
  position,
  low,
  high,
}: {
  position: number;
  low: number | null;
  high: number | null;
}) {
  return (
    <section>
      <p className="mb-1.5 text-[11px] uppercase tracking-wide text-tertiary">
        52-week range
      </p>
      <div
        className="relative h-1.5 rounded-full bg-surface-muted"
        role="img"
        aria-label={`${Math.round(position * 100)} percent of the way between the 52-week low and high`}
      >
        <span
          className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-surface bg-accent"
          style={{ left: `calc(${position * 100}% - 6px)` }}
        />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-tertiary tabular">
        <span>{formatPrice(low)}</span>
        <span>{formatPrice(high)}</span>
      </div>
    </section>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-tertiary">
        {title}
      </h3>
      <dl className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
        {children}
      </dl>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between px-3 py-2 text-sm">
      <dt className="text-secondary">{label}</dt>
      <dd className="tabular font-medium text-primary">{value}</dd>
    </div>
  );
}

/** Formats a share count in Indian shorthand, e.g. "4.43M". */
function formatVolume(volume: number | null): string {
  if (volume === null) return EMPTY_VALUE;
  if (volume >= 10_000_000) return `${(volume / 10_000_000).toFixed(2)}Cr`;
  if (volume >= 100_000) return `${(volume / 100_000).toFixed(2)}L`;
  return volume.toLocaleString("en-IN");
}

/**
 * Compares today's volume with its three-month average.
 *
 * Unusual volume often precedes or accompanies news, so a stock trading at 3×
 * its normal turnover is worth a second look.
 */
function formatVolumeRatio(
  volume: number | null,
  average: number | null,
): string {
  if (volume === null || average === null || average === 0) {
    return EMPTY_VALUE;
  }
  const ratio = volume / average;
  return `${ratio.toFixed(2)}× ${ratio >= 1.5 ? "(elevated)" : ratio <= 0.5 ? "(quiet)" : ""}`.trim();
}
