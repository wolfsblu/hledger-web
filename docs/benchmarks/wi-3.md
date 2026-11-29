# WI-3 transaction UI benchmark

Generated with `pnpm --filter @hledger-web/web bench:ui` against the deterministic Playwright fixture
API (`web/e2e/fixture-api.mjs`) seeded with 10,000 transactions.

## Environment

- Host: Windows 11 development machine, 8 vCPU
- Node: 24.19.0
- Vite: 8.4.0 development server; Chromium 159 (Playwright 1.65)
- Dataset: 10,000 synthetic transactions / 20,000 postings, `$` only, dates spanning 2026
- API: in-memory fixture, same JSON contracts as the real API. This isolates UI work; it is not a
  database benchmark.
- Each sample starts when the search box is filled (including the 50 ms debounce) and ends after
  SvelteKit navigation has updated both the URL and the result total. 16 warm samples; the first
  page load is excluded.

## Results

| Metric | Value |
| --- | ---: |
| Search/filter update p50 | 86 ms |
| Search/filter update p95 | 135 ms |
| Virtualized DOM rows at 10k items | < 60 |
| Initial server page | 100 rows (keyset) |
| Browser "load more" page | 100 rows, de-duplicated by transaction ID |

The component test `src/lib/components/TransactionTable.test.ts` renders 10,000 transactions and
asserts that fewer than 60 transaction row elements exist in the DOM. The table renders at most 120
rows before hydration as a no-JS fallback, then switches to a fixed-height window.

## Notes and decisions

- **Facets are not fetched on every list navigation.** The WI-2 facet query measured 166 ms p95 for
  all 20k transactions. The transaction page uses one list query plus the layout's small
  accounts/meta/status loads. Facets remain available through the API for a later filter-bar
  enhancement where their cost can be paid once.
- **Search debounce is 50 ms.** A 220 ms debounce pushed p95 to ~300 ms, outside the 150 ms budget.
  50 ms still coalesces rapid keystrokes but keeps the warm UI update inside budget.
- **Fixed-height windowing, not TanStack Virtual.** Rows have exactly two known heights (date group
  header, transaction row). A small prefix-offset + binary-search window keeps SSR and no-JS output
  real, avoids a store-backed virtualizer on the server, and gives the same result as a proven
  fixed-row virtualizer. TanStack Virtual was evaluated but would have required a client-only
  render path to avoid SSR measurement problems.
- **The real database adds WI-2 query time.** WI-2 measured the list query itself at 5.8 ms p95
  (empty) to 57.8 ms p95 (free text) on a LAN-class connection. With the removed facet call, the
  server-side portion of a warm filter update fits the 150 ms budget on 10k–20k journals; the
  fixture numbers above isolate the browser/navigation cost.
- **Rows are fixed height by design.** Detail content opens in the drawer, so the virtual window
  never has to measure variable row heights.

## Caveats

- The fixture API is in-memory and does not include Postgres, hledger sync, or LAN latency.
- The dataset is synthetic. Real journals with many merchants and longer descriptions do more
  full-text/ranking work; the WI-2 measurements cover that query path.
- Development-mode Vite includes HMR/client instrumentation. The production adapter-node build is
  expected to be at least as fast for this page, but the release budget should be re-run by WI-14.
