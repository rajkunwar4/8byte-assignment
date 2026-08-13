"use client";

/**
 * Loads the in-table sparkline series.
 *
 * Kept separate from `usePortfolio` on purpose. Collecting 26 price histories
 * takes around 13 seconds on a cold cache, so folding it into the main payload
 * would delay the entire table by that much. Instead the table paints from
 * `/api/portfolio` immediately and the lines arrive here afterwards.
 *
 * Fetched once per mount rather than on the 15-second cycle: the server caches
 * these for 10 minutes, so polling them would just be repeated cache hits.
 */

import { useEffect, useState } from "react";
import type { Sparkline, SparklineResponse } from "@/lib/types";

/** Fetches sparkline series for every holding. */
export function useSparklines() {
  const [series, setSeries] = useState<Record<string, Sparkline>>({});
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Guards against a state update after unmount, and lets a fast tab switch
    // abandon the request cleanly.
    const controller = new AbortController();

    fetch("/api/sparklines", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : { series: {} }))
      .then((data: SparklineResponse) => {
        setSeries(data.series ?? {});
        setIsLoading(false);
      })
      .catch((error) => {
        if (error?.name === "AbortError") return;
        // Sparklines are decoration: failing to load them should leave the
        // table entirely usable, so this is logged and otherwise ignored.
        console.error("[sparklines] failed to load:", error);
        setIsLoading(false);
      });

    return () => controller.abort();
  }, []);

  return { series, isLoading };
}
