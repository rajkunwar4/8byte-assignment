# Architecture

How the dashboard is put together, and what each decision cost.

For the data-source problems that shaped the provider layer — rate limits,
obfuscated markup, mismatched identifiers — see [TECHNICAL.md](TECHNICAL.md).
This document is about structure.

---

## The shape of it

One Next.js application. The browser talks only to `/api` on its own origin;
everything unofficial happens on the server.

```
page.tsx · hooks/ · components/
  │
  │  same-origin requests only
  ▼
/api/portfolio · /api/stream · /api/sparklines
  │
  ▼
buildPortfolio()        fetch → enrich → group → total
  │
  ├──► lib/providers    yahoo · google · resolve · http · cache
  │      │              network, retries, TTL cache
  │      ▼
  │    Yahoo Finance · Google Finance
  │
  └──► lib/ (core)      portfolio · filters · analytics · market
                        pure: no network, no clock, no React
```

The split at the bottom is the important one. The providers have every awkward
problem — auth handshakes, rate limits, markup that changes — and none of the
arithmetic. The core has the arithmetic and no way to fail at runtime.
`build-portfolio.ts` is the only module that imports both, so a bug in a data
source can never be mistaken for a bug in the maths.

## Layers

| Layer | Owns | May import | Never |
| --- | --- | --- | --- |
| `lib/portfolio`, `filters`, `analytics`, `market`, `format` | The rules: money, ordering, ranking, display | types and static data | I/O, `Date.now()`, React |
| `lib/providers/*` | Talking to two sources that do not want to be talked to | cache, http, types | the arithmetic |
| `lib/build-portfolio` | Joining the two | both | rendering |
| `app/api/*` | Transport and status codes | build-portfolio | fetching or computing directly |
| `hooks/*`, `components/*` | Presentation and client state | types and pure core | anything under `providers/` |

The last row holds today and is worth checking before it stops: no file in
`components/`, `hooks/`, or `page.tsx` imports a provider, `build-portfolio`, or
the cache.

```bash
grep -rn "providers/\|build-portfolio\|lib/cache" src/components src/hooks src/app/page.tsx
```

No match is the expected result — that is what makes "all scraping is
server-side" a property of the code rather than a convention someone has to
remember. Nothing in the tooling enforces it, so it is a lint rule waiting to be
written.

## Request path

**Cold.** `resolveSymbols` maps 26 spreadsheet codes to Yahoo symbols and
memoises them for the process. One batch quote request (~4.5s) returns prices,
52-week ranges, volume and market state together. Fundamentals go out six at a
time — Google has no batch endpoint and its pages are ~1.1 MB each. The pure
core then enriches, groups and totals with no further I/O.

**Warm.** Prices are 15s-cached, fundamentals 12h. A steady-state refresh makes
**one** upstream request; everything else is a memory read.

Sparklines are a separate endpoint on purpose: 26 price histories take ~13s
cold, which would otherwise be 13 seconds of blank table.

## Modules

```
src/
├── app/
│   ├── page.tsx              composition root — wires hooks to components
│   ├── layout.tsx            fonts, metadata, pre-paint theme script
│   └── api/                  portfolio · stream (SSE) · sparklines
├── components/
│   ├── holdings/             table, columns, toolbar, sparkline, detail, charts
│   └── common/               gain/loss, summary cards, market pill, palette
├── hooks/                    portfolio (SSE + polling) · view state (URL) ·
│                             sparklines · theme · price flash
└── lib/
    ├── types.ts              the contract shared by server and client
    ├── portfolio.ts          the spreadsheet's formulas, as pure functions
    ├── filters.ts            filter · search · sort
    ├── analytics.ts          medals, concentration, 52-week position
    ├── market.ts             trading phase and feed delay
    ├── cache.ts              TTL cache with in-flight de-duplication
    ├── data/                 holdings, symbol corrections, company marks
    └── providers/            yahoo · google · sparkline · resolve · http
```

Two splits are worth naming. `portfolio-columns.tsx` is separate from
`PortfolioTable.tsx` because adding a column and changing the layout are
different edits. `parseGoogleFinanceHtml` is exported separately from the
fetching around it, so the fragile part can be tested against saved markup with
no network.

---

## Decisions and their cost

### 1. All data access is server-side

The client never calls Yahoo or Google. Scraping stays off the user's network,
CORS never enters the picture, and every visitor shares one cache.

**Cost:** the server does work proportional to visitors, and the upstream
responses cannot be cached at a CDN edge. Correct for a dashboard with a fixed
26-row portfolio; wrong if this became per-user portfolios at scale.

### 2. Both live routes call one assembly function

`/api/portfolio` and `/api/stream` are thin wrappers over `buildPortfolio()`.

**Rejected:** letting the stream build its own payload, which would have been
marginally more direct. **Why not:** two payload builders drift, and the drift
shows up as the polling fallback disagreeing with the stream — a bug that only
appears in the environments hardest to debug.

### 3. SSE by default, polling as fallback

The brief asks for `setInterval`. SSE is the better default — the server owns
the cadence, one connection replaces four requests a minute, and the browser
reconnects itself — so both exist: SSE first, polling if it never connects.

**Rejected:** WebSockets. Price updates travel one way only, so a duplex
protocol buys nothing while adding connection management and a server that
cannot be a plain HTTP handler.

**Cost:** SSE is the transport a buffering proxy is most likely to break, which
is exactly why the polling fallback is not optional. Two transports to reason
about, and a real bug found along the way — a
client disconnecting during the 1–3s build left the route enqueuing into a
closed controller and leaking its interval. Both are fixed and regression-tested
(`tests/stream-route.test.ts`).

### 4. Sorting and filtering are pure functions, not table features

`tableFeatures({})` is deliberately empty. TanStack Table renders; `filters.ts`
decides order and membership.

**Rejected:** the library's built-in sorting. **Why not:** the interesting rule
is where missing values land — a stock with no P/E must sink to the bottom in
*both* directions, because "sort by P/E ascending" leading with stocks that have
no P/E is never what anyone meant. Splitting that rule across a library config
and our own code would mean two places to get it right.

**Cost:** re-implementing sort comparators the library already ships. Worth it
for one tested implementation.

### 5. The URL is the view state

Filters, search, sort and layout live in the query string, read through
`useSyncExternalStore` rather than mirrored into `useState`.

A filtered view survives a reload, "our losers in Power" is a link, and the back
button behaves. More importantly there is one copy of the state, so nothing
needs reconciling on navigation.

**Cost:** `replaceState` doesn't fire `popstate`, so programmatic updates must
notify subscribers by hand. Contained in one hook and covered by round-trip
tests.

### 6. Client-side filtering over 26 rows

Filtering and sorting run in memory, with no refetch. At this size every
operation is well under a millisecond.

**Cost:** the ceiling. At a few thousand holdings this moves server-side and the
toolbar becomes query parameters the API understands. The pure functions would
port directly; the hook would not.

### 7. A `Map` for the cache

Prices 15s, fundamentals 12h, sparklines 10m — the entire caching policy is
three numbers. The store is a module-level `Map`.

Two behaviours earn their place: concurrent callers for one key share a single
in-flight promise, so several open tabs on a cold cache don't fire the request
burst that trips Yahoo's rate limiter; and rejected fetches cache nothing, so
the next attempt genuinely retries instead of serving a poisoned entry for the
rest of the TTL.

**Cost:** on serverless each instance keeps its own copy, so a cold instance
refetches and total upstream traffic exceeds what one long-running server would
make. Acceptable here; the fix is Vercel KV or Redis behind the same single
entry point in `lib/cache.ts`.

### 8. Holdings are TypeScript, not a parsed spreadsheet

The 26 positions live in `lib/data/holdings.ts`, with sector subtotals verified
against the spreadsheet's own SUM rows in a comment.

**Rejected:** parsing `8byte-xl.xlsx` at runtime. **Why not:** it buys nothing —
the file doesn't change while the app runs — and costs startup I/O, a parsing
dependency, and a class of failure that has nothing to do with markets.

**Cost:** adding a holding is a code change. Correct for a case study; a real
product needs a database and this file becomes a seed.

### 9. Failure is per-cell, not per-page

Providers return data rather than throwing. A failed refresh falls back to the
last known value marked `stale`; only never-fetched data is `unavailable`.

**Cost:** every consumer handles three states instead of one. That is the price
of a table where one dead ticker costs one cell.

---

## The data contract

`lib/types.ts` is the seam between server and client, and two rules in it do
most of the work.

**Missing is `null`, never `0`.** A zero present value is indistinguishable from
a total loss once it reaches a table cell. Anything derived from a price stays
null when the price is missing, and renders as an em dash.

**Status is per value, not per request.** `DataStatus` is `live | stale |
unavailable`, attached to each quote and each set of fundamentals — because one
stock failing while the other 25 succeed is the normal case with unofficial
sources, not an exception.

Two invariants follow from computing investment before any fetch:

- Investment and portfolio weights are correct even if every network call fails.
- A sector's present value excludes unpriced holdings, so its gain/loss is
  *understated rather than wrong*, and the footer says how many are missing.

## Client state

Three kinds, kept apart:

| State | Lives in | Why there |
| --- | --- | --- |
| Server data | `usePortfolio` | Owned by the transport, replaced wholesale each tick |
| View state | the URL | Shareable, survives reload, single copy |
| Ephemeral UI | `useState` in `page.tsx` | Selected row, palette open — no reason to persist |

Update cost is bounded deliberately. Rows are memoised, so a 15-second refresh
repaints only the prices that moved. Column definitions are rebuilt only when
their context changes, keeping the array referentially stable across ticks.
`usePriceFlash` derives its diff during render using React's documented
"adjust state when props change" pattern, avoiding the extra render pass an
effect would cost on every tick. Updates pause entirely while the tab is hidden —
which also stops the server doing the work.

## Testing

94 tests, no network, well under a second. The layer boundaries are what make
that possible:
the rules are pure, so they need no mocks, and the fragile parts are isolated
enough to test against fixtures.

| Suite | Covers |
| --- | --- |
| `portfolio` | The spreadsheet's own totals — ₹15,43,060 and all six sector subtotals |
| `filters` | Sort placement of missing values; filtered totals equal visible rows |
| `analytics` | Medals rank by return not position size; 52-week clamping |
| `market` | Every `marketState` maps correctly; unknown never reports open |
| `google-parser` | Captured markup, including a case that renames every CSS class |
| `cache` | TTL expiry, in-flight de-duplication, failures never cached |
| `stream-route` | Mid-fetch disconnect neither throws nor leaks a timer |
| `view-url` | Round-trip, including `layout=grouped` in both directions |

What isn't covered: component rendering, and the live network paths by
definition. The parser test is the hedge against Google restyling; a scheduled
canary would catch drift faster.

## Where this design stops working

Honest limits, each with the change it implies:

- **Multi-instance deployment** — the in-memory cache fragments per instance.
  → shared store behind `lib/cache.ts`.
- **More than a few hundred holdings** — client-side filtering and a full-table
  repaint stop being free. → server-side query params, virtualised rows.
- **Per-user portfolios** — `HOLDINGS` is a module constant.
  → database, and `buildPortfolio` takes a portfolio id.
- **Silent source degradation** — a parser that quietly returns nulls looks the
  same as stocks that genuinely have no P/E. → a health endpoint exposing
  per-source success rates.
