/**
 * Tells the user, unambiguously, how live the numbers are.
 *
 * A dashboard that repaints every 15 seconds implies live data whether or not
 * it has any: the numbers move, so people assume they are current. This is the
 * correction: it states the exchange's actual trading state and the feed's own
 * declared delay, both taken from the data source rather than asserted by us.
 */

import type { MarketStatus } from "@/lib/types";

/** Dot and text colour per trading phase. */
const PHASE_STYLES = {
  open: { dot: "bg-gain", text: "text-gain", pulse: true },
  pre: { dot: "bg-warning", text: "text-warning", pulse: false },
  closed: { dot: "bg-tertiary", text: "text-secondary", pulse: false },
  unknown: { dot: "bg-tertiary", text: "text-tertiary", pulse: false },
} as const;

/** Renders the market status indicator. */
export function MarketStatusPill({ status }: { status: MarketStatus }) {
  const style = PHASE_STYLES[status.phase];

  return (
    <div
      className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5"
      // One live region for the whole indicator, so a screen reader announces
      // the market opening or closing without re-reading it every refresh.
      aria-live="polite"
    >
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${style.dot} ${
          style.pulse ? "live-dot" : ""
        }`}
        aria-hidden="true"
      />
      <span className="leading-tight">
        <span className={`block text-xs font-semibold ${style.text}`}>
          {status.label}
        </span>
        <span className="block text-[11px] text-tertiary">{status.detail}</span>
      </span>

      {status.delayedByMinutes !== null && status.delayedByMinutes > 0 && (
        <span
          className="ml-1 rounded border border-border-subtle px-1.5 py-0.5 text-[10px] font-medium text-tertiary"
          title={`Yahoo Finance reports this feed is delayed by ${status.delayedByMinutes} minutes. Prices are not real-time.`}
        >
          {status.delayedByMinutes}m delay
        </span>
      )}
    </div>
  );
}
