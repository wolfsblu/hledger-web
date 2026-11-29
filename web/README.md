# @hledger-web/web

SvelteKit 3 + Svelte 5 frontend for hledger-web.

![Register workbench](../screenshots/workbench-register.png)

```sh
cp .env.example .env
pnpm dev
```

The dev server proxies `/api` to the Fastify API (`API_URL`, default `http://127.0.0.1:8080`).
Production uses `adapter-node`; Caddy routes `/api/*` to the API and everything else here.

## What is implemented (WI-3)

- Ledger workbench shell: activity rail, title bar, persistent navigator, full-bleed register,
  docked transaction inspector at `2xl`, and a journal status bar. See
  [`docs/design-system.md`](../docs/design-system.md).
- App shell: Overview, Register, Accounts, Settings, responsive navigation drawer, top bar with date
  range, sync status, theme toggle, and `Cmd/Ctrl+K` command palette.
- Transactions: URL-owned filters (`from`, `to`, `account`, `q`, `status`, `minAmount`,
  `maxAmount`, `commodity`, `sort`, `cursor`), debounced search with structured highlights,
  account-tree/status/amount/commodity filters, filter chips, saved views, detail inspector, deep
  links, copy link, loading/empty/error states, and keyboard shortcuts (`j`/`k`, Enter, Esc, `/`,
  `g d`/`g t`, `?`). At `2xl` and above the filter form is a fixed navigator beside the register and
  the transaction inspector docks on the right; below that they open as sheets. Filters apply
  immediately as they change, and chips live in a reserved single-line strip so the table never
  jumps.
- The register uses accounting-native Debit and Credit columns. Amounts are exact decimal strings;
  display grouping is optional and never mutates the stored value.
- Saved views are read from and written to `/api/v1/saved-views`; mutations call `invalidateAll()`
  so the layout's saved-view list stays authoritative across refresh and journal resyncs.
- `journal:updated` SSE events refresh the current URL with `invalidateAll()`; filters and the
  current deep link are preserved.
- Accounts uses `/api/v1/accounts/tree` (loaded once in `+layout.server.ts` for the tree picker and
  accounts page). Dashboard and Settings only display real API data.
- No editing, import, reports, charts, auth, or journal writes.

## Virtualization

The transaction table uses a fixed-height window implemented in
`src/lib/components/TransactionTable.svelte`: date group headers are 26 px, rows are 42 px, and a
prefix-offset table with binary search selects the visible slice. At 10k rows the component test
asserts fewer than 60 transaction row elements are mounted. Rows stay fixed-height; details open in
the docked inspector or the sheet. Before hydration the table renders a bounded real-row fallback
(all rows for one server page, at most 120 for larger client arrays).

TanStack Virtual was evaluated. A fixed-row window was chosen instead because the two row heights
are known, server rendering should contain real rows, and the app avoids a store-backed virtualizer
during SSR. See `docs/benchmarks/wi-3.md`.

## Data rules

- Server loads call the internal API through `$lib/api/server.ts` (`API_URL` is private).
- Browser mutations call same-origin `/api` through `$lib/api/browser.ts`.
- Every response is parsed with the shared Zod schemas in `packages/contracts`; malformed responses
  become a `502` UI error instead of untyped data.
- Money is exact decimal strings. Display and comparison in `src/lib/money.ts` never use
  `Number()`.
- Servers never fetch the same data again in `onMount`; filter changes navigate so back/forward,
  refresh, and deep links all work.

## Tests

```sh
pnpm check
pnpm lint
pnpm format:check
pnpm test
pnpm build
pnpm exec playwright install chromium   # once
pnpm test:e2e
```

Playwright starts a deterministic in-memory fixture API (`e2e/fixture-api.mjs`) and the Vite dev
server. It covers loading, search/filter URL state, deep links and back/forward, the detail drawer,
saved views (create/reload/apply/delete across a simulated journal sync), keyboard navigation, the
command palette/theme, and SSE refresh without losing filters.

Warm UI benchmark (see `docs/benchmarks/wi-3.md`):

```sh
node e2e/fixture-api.mjs
# in another terminal:
API_URL=http://127.0.0.1:8099 pnpm dev -- --host 127.0.0.1 --port 4173
# back in the first terminal:
pnpm bench:ui
```

## Conventions

Svelte 5 runes, typed `$props`, snippets, server `load` functions, URL search params for filter
state, `adapter-node`, and no legacy stores. The old React/Vite app in the repository root is not
used.
