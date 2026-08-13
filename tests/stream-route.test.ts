/**
 * Tests for the SSE route's teardown behaviour.
 *
 * These cover a real bug: `buildPortfolio()` takes one to three seconds, and a
 * client that disconnects during that window used to produce
 * `ERR_INVALID_STATE: Controller is already closed` — and, worse, could leave
 * the 15-second interval running forever for a client that had already gone.
 *
 * `buildPortfolio` is mocked so the suite makes no network calls and so the
 * disconnect can be timed precisely against an in-flight fetch.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makePortfolioResponse } from "./fixtures";

const buildPortfolio = vi.hoisted(() => vi.fn());
vi.mock("@/lib/build-portfolio", () => ({ buildPortfolio }));

const { GET } = await import("@/app/api/stream/route");

/** A minimal payload; these tests care about stream lifecycle, not contents. */
const payload = makePortfolioResponse();

/** Lets a test resolve an in-flight `buildPortfolio` at an exact moment. */
function deferredBuild() {
  let release!: () => void;
  buildPortfolio.mockImplementation(
    () =>
      new Promise((resolve) => {
        release = () => resolve(payload);
      }),
  );
  return () => release();
}

let errorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  buildPortfolio.mockReset();
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  errorSpy.mockRestore();
  vi.useRealTimers();
});

/** Yields to the microtask queue so pending stream callbacks can run. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("GET /api/stream", () => {
  it("sends a payload immediately rather than waiting a full interval", async () => {
    buildPortfolio.mockResolvedValue(payload);

    const response = await GET(new Request("http://localhost/api/stream"));
    const reader = response.body!.getReader();
    const { value } = await reader.read();

    expect(new TextDecoder().decode(value)).toBe(
      `data: ${JSON.stringify(payload)}\n\n`,
    );
    await reader.cancel();
  });

  it("sets the SSE content type", async () => {
    buildPortfolio.mockResolvedValue(payload);

    const response = await GET(new Request("http://localhost/api/stream"));

    expect(response.headers.get("Content-Type")).toBe("text/event-stream");
    await response.body!.cancel();
  });

  it("does not enqueue when the client disconnects mid-fetch", async () => {
    // The exact race: abort lands while buildPortfolio is still pending, so the
    // guard *before* the await has already passed.
    const release = deferredBuild();
    const abort = new AbortController();

    const response = await GET(
      new Request("http://localhost/api/stream", { signal: abort.signal }),
    );
    await flush();

    abort.abort();
    await response.body!.cancel();
    release();
    await flush();

    // The old code reached controller.enqueue() here and threw.
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("stops refreshing after a disconnect during the first fetch", async () => {
    // The leak: the abort listener used to be registered *after* the first
    // await, so an abort during that window was never observed and the
    // interval below kept calling buildPortfolio forever.
    vi.useFakeTimers();
    const release = deferredBuild();
    const abort = new AbortController();

    const response = await GET(
      new Request("http://localhost/api/stream", { signal: abort.signal }),
    );
    await Promise.resolve();

    abort.abort();
    release();
    await vi.advanceTimersByTimeAsync(0);

    const callsAtDisconnect = buildPortfolio.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000); // four missed intervals

    expect(buildPortfolio.mock.calls.length).toBe(callsAtDisconnect);
    await response.body!.cancel();
  });

  it("keeps streaming when a single refresh fails", async () => {
    // A transient upstream failure should be logged and survived, not fatal:
    // the client keeps whatever it last received.
    buildPortfolio
      .mockRejectedValueOnce(new Error("Yahoo 429"))
      .mockResolvedValue(payload);

    const response = await GET(new Request("http://localhost/api/stream"));
    await flush();

    expect(errorSpy).toHaveBeenCalledWith(
      "[api/stream] failed to push update:",
      expect.any(Error),
    );
    // Stream still open and readable rather than torn down.
    expect(response.body!.locked).toBe(false);
    await response.body!.cancel();
  });
});
