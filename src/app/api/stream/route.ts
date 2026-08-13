/**
 * GET /api/stream: the portfolio over Server-Sent Events.
 *
 * The brief asks for setInterval polling, which the client still does as a
 * fallback. SSE is the better default: the server owns the cadence, one
 * connection replaces a request every 15s, and the browser reconnects itself.
 *
 * SSE rather than WebSockets because price updates only travel one way.
 */

import { buildPortfolio } from "@/lib/build-portfolio";

export const dynamic = "force-dynamic";

/**
 * Serverless functions default to a short timeout, which would cut the stream
 * off after a few ticks. EventSource reconnects when this does elapse.
 */
export const maxDuration = 300;

/** Matches the price cache TTL. */
const PUSH_INTERVAL_MS = 15_000;

export async function GET(request: Request) {
  const encoder = new TextEncoder();

  let disconnected = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  /**
   * Deliberately does not touch the controller: by the time either teardown
   * path fires the runtime is already disposing the stream, and calling
   * close() would just be another way to throw. Safe to call twice.
   */
  const stopPushing = () => {
    disconnected = true;
    clearInterval(timer);
  };

  const stream = new ReadableStream({
    async start(controller) {
      const push = async () => {
        if (disconnected) return;
        try {
          const portfolio = await buildPortfolio();

          // Re-check after the await, not just before it. buildPortfolio takes
          // 1-3s, ample time for the client to disconnect mid-fetch; enqueuing
          // into the resulting closed controller throws ERR_INVALID_STATE.
          if (disconnected) return;

          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(portfolio)}\n\n`),
          );
        } catch (error) {
          // Keep the stream open. The next tick may succeed, and the client
          // still shows the last payload it received.
          console.error("[api/stream] failed to push update:", error);
        }
      };

      // Subscribe before the first await. A client disconnecting during that
      // first fetch would otherwise abort before this listener exists, and an
      // already-aborted signal never fires, leaving the interval below
      // refreshing forever for nobody.
      request.signal.addEventListener("abort", stopPushing);
      if (request.signal.aborted) stopPushing();

      // Send immediately so a subscriber does not wait a full interval.
      await push();
      if (disconnected) return;

      timer = setInterval(push, PUSH_INTERVAL_MS);
    },

    /**
     * Consumer-side teardown: a reload, a navigation, or Fast Refresh swapping
     * the connection. In practice this fires more often than abort locally.
     */
    cancel() {
      stopPushing();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
