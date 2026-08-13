# Portfolio Dashboard

A live dashboard for 26 Indian equity holdings across 6 sectors. Prices come
from Yahoo Finance, P/E and latest earnings from Google Finance, and the table
refreshes every 15 seconds.

Next.js (App Router), TypeScript, Tailwind CSS, TanStack Table, Recharts.

> Both sources are unofficial, and Yahoo reports its own feed as **15 minutes
> delayed**. The dashboard states this on screen rather than implying live
> prices. See [TECHNICAL.md](TECHNICAL.md).

| Document | What's in it |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the code is structured, and what each design decision cost |
| [TECHNICAL.md](TECHNICAL.md) | The data-source problems — rate limits, scraping, mismatched identifiers — and how each was solved |

---

## Getting started

Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. The first load takes a few seconds while
fundamentals are fetched for all 26 holdings; after that everything is cached.

No environment variables or API keys are needed.

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm test` | Run the test suite |
| `npm run lint` | ESLint |

---

## Features

**Holdings table** — the spreadsheet's columns (Company, CMP, Avg cost, Qty,
Invested, Present value, Gain/Loss, Weight, P/E, Latest earnings) plus a 5-day
sparkline and each stock's move since the previous close.

- Flat list by default, with a **By sector** toggle for the spreadsheet's
  grouping and subtotal rows.
- Columns sort none → ascending → descending → none. Holdings with no value for
  a column sink to the bottom either way rather than being treated as zero.
- Filters for gainers, losers and sector, plus search across name, exchange code
  and sector. All client-side over 26 rows, so it is instant.
- Filter state lives in the URL (`?filter=losers&sector=Power`), so a view
  survives a reload and can be shared.
- 🥇🥈🥉 on the three best performers by return percentage, not absolute rupees,
  which would only rank position size.
- Click a row for a detail panel: 52-week position, day range, volume against
  its 3-month average, fundamentals, and the company logo where one exists.

**Headline figures follow the filters.** The summary cards describe what is on
screen, so they always agree with the rows beneath. Filter to Power and Invested
drops from ₹15,43,060 to ₹1,58,860, with a *Filtered* chip and the
portfolio-wide figure kept as context.

**Sector panel** — an allocation donut and a per-sector breakdown, both of which
double as filter controls. Visible regardless of the table's grouping mode, so
the sector-level summaries stay on screen.

**Market status** — trading state derived from the exchange's own `marketState`
rather than hardcoded hours, so it stays correct on public holidays, plus the
feed's declared delay.

**⌘K** opens a search over holdings, sectors and view actions.

**Theming** — light by default, dark one click away and remembered. A blocking
script applies the stored theme before first paint, so there is no flash.

---

## How it works

```
Browser
  │  SSE, falling back to polling every 15s
  ▼
/api/stream ──┐
              ├─► buildPortfolio()
/api/portfolio┘         │
                        ├─► resolveSymbols()     spreadsheet code → Yahoo symbol
                        ├─► fetchQuotes()        one batch call: prices, 52w
                        │                        range, volume, market state
                        ├─► fetchFundamentals()  one page per holding (12h cache)
                        └─► portfolio.ts         investment, gain/loss, rollups

/api/sparklines ─────►  26 short price histories (10m cache, loaded after paint)
```

Every outbound request happens on the server. The browser only talks to `/api`
on its own origin, which keeps scraping off the client, avoids CORS, and lets
all visitors share one cache.

Three things worth knowing, all explained in [TECHNICAL.md](TECHNICAL.md):

- Prices are fetched in **one batch request**, not one per stock. Yahoo
  rate-limits hard enough that per-symbol fetching fails outright.
- The spreadsheet's exchange codes are **not one identifier system**, and Yahoo
  does not accept the BSE numeric form.
- Sparklines load **separately**, because 26 price histories take ~13 seconds
  and must not delay the table.

---

## Project structure

```
src/
├── app/
│   ├── page.tsx              dashboard shell and state wiring
│   ├── layout.tsx            fonts, metadata, theme bootstrap
│   ├── globals.css           design tokens (light + dark)
│   └── api/                  portfolio, stream (SSE), sparklines
├── components/
│   ├── holdings/             table, columns, toolbar, sparkline, marks,
│   │                         detail panel, sector charts
│   └── common/               gain/loss value, summary cards, market pill,
│                             theme toggle, command palette
├── hooks/                    portfolio (SSE + polling), sparklines, view state
│                             (URL-synced), theme, price flash
└── lib/
    ├── portfolio.ts          the arithmetic
    ├── filters.ts            filter / search / sort
    ├── analytics.ts          medals, concentration, 52-week position
    ├── market.ts             trading state and feed delay
    ├── cache.ts              TTL cache with request de-duplication
    ├── data/                 holdings, symbol corrections, company marks
    └── providers/            yahoo, google, sparkline, resolve, http

tests/                        94 tests, no network access
```

The `lib` modules above have no network, no clock and no React. The money
calculations, ranking rules and filtering logic can each be read and tested on
their own, so a bug in a data provider cannot be mistaken for a bug in the
arithmetic.

[ARCHITECTURE.md](ARCHITECTURE.md) covers the layer boundaries this rests on,
and the trade-off behind each decision — server-side-only data access, SSE with
a polling fallback, an in-memory cache, filtering in pure functions rather than
table features — including where each one stops working.

---

## Testing

```bash
npm test
```

94 tests, no network access:

- **Portfolio arithmetic** against the spreadsheet's own totals, including the
  grand total of ₹15,43,060 and all six sector subtotals.
- **Filtering and sorting**, including that unpriced holdings are excluded from
  gainers/losers and sink to the bottom of any sort.
- **Filtered totals** sum to exactly the rows left visible.
- **URL round-trip**, including that `layout=grouped` survives both directions.
- **Analytics**: medals rank by return not position size, and the 52-week
  position clamps when a live price overshoots the reported extremes.
- **Market status**: every `marketState` maps correctly, and an unknown state
  never reports as open.
- **The Google Finance parser** against captured markup, including a case that
  renames every CSS class.
- **The cache**: TTL expiry, request de-duplication, failures never cached.
- **The SSE route**: a client disconnecting mid-fetch neither throws nor leaks
  a refresh timer.

---

## Deployment

Deploys to Vercel with no configuration:

```bash
npx vercel
```

The cache lives in process memory, so each serverless instance keeps its own
copy. A cold instance simply refetches, but it means more upstream requests than
a single long-running server. For sustained traffic this would move to Vercel KV
or Redis; `src/lib/cache.ts` has one entry point, so that is a contained change.

The SSE endpoint needs a runtime supporting streaming responses. It works on
Vercel's Node runtime; behind a buffering proxy the client detects the failure
and falls back to polling. `maxDuration = 300` keeps the connection from being
cut after a few ticks.

---

## Known data caveats

- **Purchase prices are not adjusted for corporate actions.** HDFC Bank shows a
  large loss because the spreadsheet records a pre-bonus purchase price against
  a post-bonus market price.
- **Some stocks genuinely have no P/E** — normal for loss-making or thinly
  covered companies. These render as `—`, matching the `#N/A` in the source.
- **LTIMindtree now trades as LTM Limited**, so the spreadsheet's `LTIM` code
  resolves on neither source. Corrected in `src/lib/data/symbol-map.ts`.
- **Only 8 of 26 companies have an obtainable logo.** Table rows use generated
  monogram tiles for consistency; real wordmarks appear in the detail panel.
  See [public/logos/CREDITS.md](public/logos/CREDITS.md).
