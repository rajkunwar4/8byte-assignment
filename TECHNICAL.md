# Technical write-up

Key challenges in building this dashboard, and how each was handled.

The hard problems were not on the frontend. Rendering a grouped, sortable table
is well-trodden work. Getting trustworthy data out of two APIs that do not
officially exist, for a portfolio whose identifiers match neither of them, is
where the engineering went.

---

## 1. The exchange codes are two identifier systems in one column

The spreadsheet has a single `NSE/BSE` column, but it holds two incompatible
formats:

- 6 holdings use NSE alphabetic tickers — `HDFCBANK`, `AFFLE`, `DMART`
- 20 use BSE numeric scrip codes — `532174`, `500400`, `542651`

The obvious approach is to append Yahoo's exchange suffix. That breaks silently
for most of the portfolio:

```
500400.BO  → 404  "No data found, symbol may be delisted"
532174.BO  → 404
542651.BO  → 404
511577.BO  → 200  (works, inconsistently)
```

Yahoo wants the alphabetic ticker. The one numeric code that *does* resolve
makes the failure worse, because a naive implementation passes a spot check and
fails on the other nineteen.

Google Finance has the opposite behaviour: it accepts either form, as
`HDFCBANK:NSE` or `500400:BOM`.

**Solution.** A resolution layer (`src/lib/providers/resolve.ts`) ordered by
confidence: recorded renames first, then NSE codes as `.NS`, then a verified
BSE lookup table, then a Yahoo search by company name for anything unrecognised.
All 20 BSE mappings were checked against Yahoo before being committed. The
search fallback means a holding added to the spreadsheet later still works
without editing the lookup table.

## 2. Yahoo rate-limits hard enough to break per-symbol fetching

Fetching each stock's price individually returned prices for **1 of 26
holdings**. The rest were HTTP 429.

The behaviour is a per-IP limit with a long penalty window: exceed it and
requests keep failing for minutes, well after the burst that caused it. That
made it confusing to diagnose, since the same request would succeed in
isolation and fail in a batch.

The arithmetic settles it. At 26 requests per refresh on a 15-second cadence,
per-symbol fetching means **104 requests a minute, indefinitely**. No amount of
retry or backoff makes that work; the design was wrong.

**Solution.** Fetch all 26 prices in a single batch request — **4 requests a
minute instead of 104**. The batch endpoints require a session cookie plus a
crumb token (`v7/finance/quote` and `v10/finance/quoteSummary` both return 401
unauthenticated), so this goes through `yahoo-finance2`, which performs that
handshake. One call returns all 26 symbols in about 4.5s cold.

That single response also carries the 52-week range, day range, volume and
market state, so the detail panel costs no extra requests.

## 3. Scraping Google Finance without depending on its markup

Google Finance has no API, and P/E and latest earnings have to come from
somewhere. Two obstacles:

A bare request returns a 302. Following redirects reaches the real quote page,
but only with browser-like headers; without a realistic `User-Agent` the request
diverts to a consent flow.

More importantly the markup is machine-generated:

```html
<div class="SwQK7">P/E ratio</div><div class="dO6ijd">31.48</div>
```

Those class names are obfuscated and rotate on each deploy. A scraper written
against `.dO6ijd` works today and breaks without warning.

**Solution.** Anchor on the visible label text instead of the markup. The parser
matches the generic shape "a div containing a known label, followed by a div
containing its value", which survives a restyle because the labels are what
human readers see. `parseGoogleFinanceHtml` is exported separately from the
fetching and tested against captured markup, including a case that renames every
CSS class and asserts the same values are still found.

Note on the column: the spreadsheet's *Latest Earnings* is literally
`GOOGLEFINANCE(code, "EPS")`, so EPS is what it means.

## 4. Rate limits and page weight, handled by caching

A Google Finance quote page is roughly 1.1MB. Twenty-six of them is a ~28MB
sweep, and doing that every 15 seconds is both absurd and unnecessary, since
P/E and EPS only change when a company reports.

The whole caching policy is three numbers:

| Data | TTL | Rationale |
| --- | --- | --- |
| Prices | 15s | Matches the refresh cadence; one batch request per tick |
| Fundamentals | 12h | Move quarterly, and the pages are large |
| Sparklines | 10m | Trend context, not a live price |

A steady-state refresh therefore makes **one** upstream request and reads
everything else from memory.

Two details in `src/lib/cache.ts` do real work. Concurrent callers for the same
key share one in-flight promise, so a cold cache with several browser tabs open
does not fire duplicate requests — precisely the burst that triggers §2. And
failed fetches are never cached, so the next attempt genuinely retries instead
of serving a poisoned entry for the rest of the TTL.

The cache is a module-level `Map`. The data is small, disposable and regenerates
in seconds, so process memory is the right store. On serverless each instance
keeps its own copy; for sustained traffic this would move to Vercel KV or Redis,
which is a contained change behind one function.

## 5. The spreadsheet is a snapshot, and the market moved

Two holdings turned out to be stale reference data rather than integration bugs,
which is worth distinguishing because they look identical: a code that returns
nothing.

**LTIMindtree no longer exists under that name.** `LTIM` fails on *both* sources.
That is the tell: a format problem breaks one source, a dead identifier breaks
both. Working back through Google Finance's page for BSE scrip `540005` gave the
current name, LTM Ltd, and from there the live ticker `LTM.NS`.

**Savani Financials is now Mantra Capital**, a loss-making microcap with no
reported P/E and negative EPS — which matches the `#N/A` already sitting in the
spreadsheet. Not an error to fix; data to display honestly.

Both live in `RENAMED_SECURITIES` with a note recording what happened.

The spreadsheet also contains copy-paste errors in its own formulas: several
rows look up scrip `524200` regardless of the company, and Gensol's row queries
`BORORENEW`. The dashboard treats the `NSE/BSE` column as the source of truth
and ignores the formulas.

## 6. Not implying real-time data we do not have

A dashboard that repaints every 15 seconds implies live prices whether or not it
has them — the numbers move, so users assume they are current.

Two fields prevent that, both from the source rather than assumed:

- `marketState` reports whether the exchange is actually trading. Deriving this
  from hardcoded NSE hours would be wrong on every public holiday.
- `exchangeDataDelayedBy` reports **15 minutes** for NSE, so the interface says
  so plainly rather than claiming real-time data.

When the market is closed the header says so and labels the prices as a closing
snapshot.

## 7. Failure is per-cell, not per-page

With two unofficial sources and 26 holdings, something is always unavailable.
The principle is that one bad stock costs one cell, never the table.

- Providers return data rather than throwing. A failed fetch falls back to the
  last known value marked `stale`; only never-fetched data is `unavailable`.
- Values depending on a price stay `null` when there is no price. They are never
  defaulted to zero, because a zero present value is indistinguishable from a
  total loss once it reaches the table.
- Investment and portfolio weightings come from static data, so they stay correct
  even if every network call fails.
- The footer reports how many prices are missing, so an understated total is
  explained rather than silently wrong.

The three holdings with no P/E are not parser failures; those pages genuinely
omit the label, verified against the raw HTML.

## 8. Real-time updates

Server-Sent Events are the default transport: the server owns the cadence and
one connection replaces a request every 15 seconds. The client falls back to
`setInterval` polling if SSE cannot be established. Both pause while the tab is
hidden.

SSE rather than WebSockets because price updates travel one way only.

One bug worth recording: `buildPortfolio()` takes 1–3 seconds, so a client
disconnecting mid-fetch left the code enqueuing into a closed controller
(`ERR_INVALID_STATE`) and, worse, leaked the 15-second interval because the
abort listener was registered after the first `await`. An already-aborted signal
never fires. Both are fixed and covered by regression tests.

---

## Known data caveats

These are properties of the data, surfaced in the UI rather than hidden:

- **Purchase prices are not adjusted for corporate actions.** HDFC Bank shows a
  large loss because the spreadsheet records a pre-bonus purchase price against
  a post-bonus market price. Reconciling this needs a corporate-actions history
  none of these sources provide.
- **Some stocks genuinely have no P/E**, which is normal for loss-making or
  thinly covered companies. These render as `—`, matching the spreadsheet.
- **Only 8 of 26 companies have an obtainable logo.** See
  `public/logos/CREDITS.md`.

## What I would do next

- Move the cache to a shared store for multi-instance deployments.
- Add a health endpoint exposing per-source success rates, so silent degradation
  is observable rather than noticed in the UI.
- Adjust historical prices for splits and bonuses, which needs a data source
  none of these APIs provide.
- Add a scheduled check asserting the Google parser still finds P/E for a
  known-good ticker, to catch scraper drift within a day.
