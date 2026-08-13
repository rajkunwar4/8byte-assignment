"use client";

/**
 * Keeps the dashboard's portfolio data fresh.
 *
 * Server-Sent Events are the primary transport: the server owns the cadence
 * and pushes a new payload every 15 seconds. If SSE is unavailable (a proxy
 * that buffers it, say), the hook falls back to `setInterval` polling, which is
 * what the brief asks for.
 *
 * Either way, updates pause while the tab is hidden. A background tab does not
 * need live prices, and stopping the timer stops the server doing the work.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { PortfolioResponse } from "@/lib/types";

/** Matches the server's push interval and the price cache TTL. */
const POLL_INTERVAL_MS = 15_000;

/** What the hook hands back to the dashboard. */
interface UsePortfolioResult {
  portfolio: PortfolioResponse | null;
  /** True only during the very first load, so the table can show a skeleton. */
  isLoading: boolean;
  /** Set when the most recent refresh failed; previous data stays on screen. */
  error: string | null;
  /** Which transport is currently delivering updates. */
  transport: "stream" | "polling";
  /** Triggers an immediate out-of-band refresh, for the retry button. */
  refresh: () => void;
}

/** Subscribes to live portfolio updates. */
export function usePortfolio(): UsePortfolioResult {
  const [portfolio, setPortfolio] = useState<PortfolioResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [transport, setTransport] = useState<"stream" | "polling">("stream");

  /** Set once SSE delivers a payload, so we know not to start polling. */
  const streamWorking = useRef(false);

  /** Fetches once over plain HTTP. Used for polling and manual refresh. */
  const fetchOnce = useCallback(async () => {
    try {
      const response = await fetch("/api/portfolio");
      if (!response.ok) {
        throw new Error(`Server responded ${response.status}`);
      }
      setPortfolio((await response.json()) as PortfolioResponse);
      setError(null);
    } catch (cause) {
      // Keep whatever is already on screen: a stale price beats a blank table.
      setError(cause instanceof Error ? cause.message : "Failed to load data");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let eventSource: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    /** Opens the SSE connection and mirrors its payloads into state. */
    const startStream = () => {
      eventSource = new EventSource("/api/stream");

      eventSource.onmessage = (event) => {
        streamWorking.current = true;
        setPortfolio(JSON.parse(event.data) as PortfolioResponse);
        setIsLoading(false);
        setError(null);
        setTransport("stream");
      };

      eventSource.onerror = () => {
        // The browser retries SSE on its own, but if it never worked at all the
        // environment probably cannot support it: switch to polling for good.
        if (!streamWorking.current) {
          eventSource?.close();
          eventSource = null;
          setTransport("polling");
          void fetchOnce();
          pollTimer = setInterval(fetchOnce, POLL_INTERVAL_MS);
        }
      };
    };

    /** Closes whichever transport is currently open. */
    const stop = () => {
      eventSource?.close();
      eventSource = null;
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    /** Suspends updates for a hidden tab and resumes on return. */
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stop();
        return;
      }
      // Fetch immediately on return so the user never looks at a stale price
      // while waiting for the next tick.
      void fetchOnce();
      startStream();
    };

    startStream();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stop();
    };
  }, [fetchOnce]);

  return { portfolio, isLoading, error, transport, refresh: fetchOnce };
}
