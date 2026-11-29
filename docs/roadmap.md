> **Sanitized public copy.**
>
> Hostnames, IP addresses, database URLs, session secrets, usernames, and other
> internal identifiers have been replaced with placeholders. Keep the real values
> in a private secret store or a private operations repository. Do not add them back here.

# Roadmap

Each work item is intended to fit **one session** and leave the app runnable. Do not start the next
item until the current one meets its acceptance criteria and is committed.

## Sequencing

```
WI-0  Foundation + feasibility spike
  │
WI-1  Journal sync + data model
  │
WI-2  Read API + search
  │
WI-3  Web shell + transaction browsing
  │
WI-4  Service auth + deployment baseline
  │
WI-5  Reports + dashboard (read-only)
  │
WI-6  Safe journal writer + transaction CRUD
  │
WI-7  CSV parsing + column mapping + preview
  │
WI-8  Import commit + dedup + history/undo
  │
WI-9  Classifier v1: normalisation + exact merchant + rules
  │
WI-10 Classifier v2: fuzzy kNN + confidence + backtest + special cases
  │
WI-11 Import review UX (the hero flow)
  │
WI-12 Learning loop + rules management
  │
WI-13 Onboarding + settings + polish
  │
WI-14 Hardening + packaging + release
```

Dependencies are strict for 0→1→2→3. Auth/deployment (4) lands before the first LAN exposure.
Reports (5) and writer (6) both depend on the index; writer must land before import commit (8). CSV
parse (7) is needed for commit. Classifier v1/v2 (9/10) can be developed against indexed
transactions before the import UI; the review UI (11) needs 8 + 10. Learning loop (12) needs 11.
Polish (13) and release (14) are last.

If a work item grows beyond one session, split it and add the new item to this file rather than
silently overrunning.

---

## WI-0 — Foundation + feasibility spike

**Goal:** Make the technical bets explicit, scaffold the repo, and measure the hledger CLI and
classifier baseline on a real journal.

**In scope**

- ADRs: CLI as accounting engine, SvelteKit 3 + Svelte 5 frontend, Fastify backend, PostgreSQL
  read model/app state, auth model, classifier approach, licensing.
- pnpm workspace with `web/` (SvelteKit + Svelte 5), `server/` (Fastify), `packages/contracts`,
  `packages/core`, `packages/db`, `packages/test-fixtures`. The legacy React/Vite `src/` tree is
  ignored and left untouched.
- TypeScript strict, ESLint, Prettier, `svelte-check`, Vitest, Playwright, CI (lint, typecheck, unit
  tests, Postgres service, migrations).
- `hledger` adapter skeleton: version detection, `run(args)`, typed errors, `print`/`check`
  wrappers, `HLEDGER_BIN` support.
- Postgres baseline: `DATABASE_URL`, connection pool, Drizzle schema/migrations, `/health` database
  check, a disposable Docker Postgres for local tests, and a documented connection from app
  containers to the existing instance (`{{internal-ip-1}}:5432` on the homelab). **No test database on the
  shared homelab Postgres.**
- Fixture journals: single commodity, multi-commodity, include files, CRLF, Unicode, duplicates,
  split transactions, parse errors.
- Feasibility benchmark:
  - sync time and output size for a 1k/10k/20k transaction journal
  - report latency for common ranges
  - Postgres write/read/search latency from the app container to the homelab database
  - a throwaway exact-merchant + fuzzy-kNN classifier evaluated with an expanding-window split on
    an anonymised real journal if available, otherwise a clearly labelled synthetic fixture
- Decision log with actual numbers. WI-0 measured JSON full sync at 7.8 s / 25 MB for 10k rows and
  CSV at 3.0 s / 2.0 MB; **CSV is the primary index, JSON is enrichment**.

**Out of scope**

- Any real UI beyond a SvelteKit placeholder page and `/health`.
- Authentication (WI-4).
- Persisting classifier feedback.
- Journal writes.

**Deliverables**

- Repo scaffold that `pnpm install && pnpm dev` starts both `web/` and `server/`.
- `/health` returns app version, hledger version, database connectivity, journal path, and last sync
  status.
- `docs/benchmarks/wi-0.md` with methodology and results.
- ADRs updated with the measured verdict.

**Acceptance criteria**

- CI is green with a Postgres service, from a clean database.
- `svelte-check`, ESLint, and Prettier pass for `web/`; TypeScript checks pass for `server/`.
- `HLEDGER_BIN` missing produces a clear, actionable error.
- `DATABASE_URL` missing or unreachable produces a clear, actionable error.
- Migrations apply from scratch and a rollback/snapshot path is documented.
- The benchmark runs reproducibly from a documented command.
- The classifier spike reports top-1/top-3 by seen/unseen merchant; no accuracy claim without a
  real/anonymised dataset.
- The team can state, with numbers, whether JSON full sync meets the performance budget for the
  target journal size, and whether LAN Postgres latency is acceptable.

**Risks**

- hledger output differences across versions. Pin a tested version and record the matrix.
- The real journal may not be available. Use synthetic data for mechanics only and mark accuracy
  as unproven.

**Size:** M

**Demo:** `pnpm dev`, open the placeholder, `/health` shows hledger 1.52.x, benchmark report open.

---

## WI-1 — Journal sync + data model

**Status:** Done (2026-11-29). See [`benchmarks/wi-1.md`](benchmarks/wi-1.md) for measured sync
times. The read model, advisory-lock single-flight sync, SSE updates, typed read API, and tests are
in place. Two measured deviations from the sketch: source ranges come from the background full JSON
enrichment (WI-6 must re-verify the fingerprint before editing), and the postings tags GIN index is
deferred until WI-2 tag search because it added ~150 ms to the 10k bulk index path.

**Goal:** Turn the journal into a reliable, searchable read model that stays in sync with disk.

**In scope**

- `JournalService`: discover files via `hledger files`, watch the **local** working copy
  (`{{journal-dir}}`, mounted as `{{journal-mount}}`) with `chokidar`, debounce. Never watch the network
  mount; the off-host backup copy is backup/archive only.
- Initial sync on startup; hash-based change detection; last-good snapshot on parse errors.
- Parse `hledger print -O csv` as the primary transaction/posting index; parse `accounts --types`.
- Background/lazy `print -O json` enrichment for tags, comments, and source ranges; targeted lookup
  before edits.
- Postgres schema + Drizzle migrations: transactions, postings, accounts, journal state, search
  documents, `tsvector`/GIN indexes, `pg_trgm`.
- Stable fingerprint + occurrence ordinal IDs; `previous_id` support.
- Full reindex in a Postgres transaction; generation counter; last-good-state behavior on parse
  errors.
- Postgres advisory lock for sync; `LISTEN/NOTIFY` for `journal_updated`.
- SSE endpoint for `journal:updated` and sync status.
- Basic read API: list transactions (paginated, date-sorted), get one, list accounts/tree, list
  payees/tags, sync status.
- Structured error type that preserves hledger's file/line message.

**Out of scope**

- Search query language (WI-2).
- Reports (WI-5).
- Writes (WI-6).

**Deliverables**

- `/api/journal/status`, `/api/transactions`, `/api/transactions/:id`, `/api/accounts`,
  `/api/accounts/tree`, `/api/meta`.
- Fixture-backed integration tests against a dedicated test database.
- A sync timeline log (file, mtime, hash, duration, counts) in the app data dir.

**Acceptance criteria**

- External edits to the journal or an included file appear in the API within 2 s (typical journal).
- A malformed journal keeps the previous index available and exposes a `last_error` with file/line.
- 10k transactions index in under 4 s on the Windows reference machine (under 3 s on Linux CI),
  excluding LAN latency.
- Amounts are exact decimals; a test asserts no float rounding for values like `0.1 + 0.2`.
- Identical duplicate transactions get distinct stable IDs; re-syncing unchanged content yields the
  same IDs.
- Account types come from hledger, not hard-coded name prefixes.
- Dropping and rebuilding the derived index tables (leaving app-state tables intact) works from a
  clean migration.
- Two concurrent sync attempts serialise via the advisory lock; one wins and the other coalesces.
- Search documents and `tsvector` values update when postings/tags change.

**Risks**

- CSV parsing of amounts/commodities/status/comments needs golden tests. JSON is larger and slower;
  keep it for enrichment, not the initial index.
- Windows file watching and path casing. Add explicit tests.

**Size:** L

**Demo:** Edit the journal in a text editor; the API/status and transaction list reflect the change
without restarting.

---

## WI-2 — Read API + search

**Status:** Done (2026-11-29). See [`benchmarks/wi-2.md`](benchmarks/wi-2.md). The structured `q`
parser, trigram typo candidates, relevance sort/highlights, facets, saved views, and the posting tag
GIN index are in place. Measured deviations: relevance uses `ts_rank` (not `ts_rank_cd`) because it
is roughly 3× cheaper; index-friendly candidate `UNION`s replace a single FTS/ILIKE/trigram `OR`
that fell back to a sequential scan; saved views keep `sort` in a typed text column beside the
`query` JSONB. `postings_tags_idx` and `transactions_tags_idx` use `jsonb_path_ops` and are used by
tag containment filters.

**Goal:** Make the read model queryable with fast, composable search and filters.

**In scope**

- Postgres full-text search: `tsvector` generated column over `search_text`, GIN index, and
  `pg_trgm` indexes for fuzzy merchant/description matching.
- Query parser: free text, quoted phrases, negation, `account:`, `amount:>=`, `date:`, `status:`,
  `tag:`. Compile to parameterised SQL and `websearch_to_tsquery`.
- Pagination (cursor or offset with a stable tiebreaker), sorting (date, amount, description),
  total counts.
- Facets: accounts, payees, tags, statuses, date range, commodities.
- Saved views CRUD using JSONB.
- Query performance tests with a seeded 20k journal and a Postgres instance.

**Out of scope**

- UI (WI-3).
- Natural-language querying.
- Full hledger query syntax.

**Deliverables**

- `/api/v1/transactions` with typed filters, Postgres FTS, relevance, and highlights.
- `/api/v1/search/facets`, `/api/v1/saved-views` CRUD.
- Zod contracts in `packages/contracts` are the source of truth; there is no OpenAPI generation step
  for the new API.

**Acceptance criteria**

- p95 search latency < 50 ms for 20k transactions with local Postgres, < 100 ms over the LAN.
- Queries with quotes, apostrophes, `%`, `_`, and Unicode do not error or inject SQL.
- Pagination is stable when new transactions are added between pages.
- A saved view round-trips exactly and remains valid after a resync.
- Facet counts match the filtered result set.
- An empty query returns the newest transactions, not an error.
- Trigram search finds a typo'd merchant (`STARBUKS`) without returning unrelated accounts.

**Risks**

- FTS tokenisation of account names with colons. Normalise `search_text` rather than relying on raw
  punctuation; verify `simple` configuration behavior with the golden fixtures.

**Size:** L

**Demo:** Search `coffee account:expenses date:2026`, see highlighted results and facets; save the
view.

---

## WI-3 — Web shell + transaction browsing

**Status:** Done (2026-11-29). See [`benchmarks/wi-3.md`](benchmarks/wi-3.md) for the warm UI
measurements and virtualization choice. Implemented routes are Dashboard, Transactions, Accounts,
and Settings. Import/Reports/Rules are intentionally omitted rather than shown as dead navigation
until their work items exist. The top bar date range and command palette are real; the transactions
page uses `+page.server.ts` loads, URL-owned filters, 100-row keyset pages with a de-duplicated
"load more", API-backed saved views, an SSE refresh path, and a fixed-height virtual window. Filters are a left drawer below `2xl` and a
persistent rail aligned to the table at `2xl+`; filters apply immediately, chips use a reserved
single-line strip, and account trees can be expanded/collapsed in bulk. The
facet aggregate is deliberately not fetched on every list navigation (WI-2 measured 166 ms p95 for
all 20k rows); it remains available for a later filter-bar enhancement.

**Goal:** A polished, keyboard-friendly SvelteKit UI for the core browse/search experience.

**In scope**

- New SvelteKit 3 + Svelte 5 app in `web/`; the legacy React/Vite `src/` is ignored.
- App shell: sidebar (Dashboard, Transactions, Accounts, Settings), top bar, global command palette
  (Cmd/Ctrl+K), theme toggle, sync status. Unimplemented destinations (Import, Reports, Rules) are
  omitted rather than linked as dead navigation.
- Design system: Tailwind 4 tokens, lucide-svelte icons, accessible native controls/dialogs,
  typography, tabular numerals, light/dark. (shadcn-svelte/bits-ui was not needed for this slice and
  is not a dependency.)
- Transactions page: virtualized table, date grouping, amount colour rules, account chips, status,
  import badge, detail drawer.
- Filters: date range presets, account tree picker, amount range, status, text search; filter chips;
  clear all. Filter state lives in `{{host-1}}`.
- Deep-linkable URL state; saved views; empty/loading/error states.
- Keyboard: j/k, Enter, Esc, `/` focus search, `g t` etc.; shortcut help overlay.
- Deep link to a transaction; copy link.
- SvelteKit `+page.server.ts` loads for initial data; Svelte 5 runes for local state; form actions
  for mutations; `svelte-check` clean.

**Out of scope**

- Authentication, sessions, and public/LAN exposure (WI-4). Keep this running on localhost until
  WI-4 lands.
- Editing/creating (WI-6).
- Reports (WI-5).
- Import (WI-7+).

**Deliverables**

- SvelteKit app wired to the typed API client.
- A small component gallery or route for the core primitives (optional but useful).
- Playwright tests for search, filters, detail drawer, keyboard navigation.

**Acceptance criteria**

- 10k-row result set scrolls smoothly; no layout shift when data loads.
- Search/filter changes feel instant (optimistic or prefetched); p95 UI update < 150 ms warm.
- Every filter is reflected in the URL and survives refresh/back-forward.
- Keyboard-only navigation can open a transaction and return to the list.
- Empty states explain what to do next; errors are actionable, not raw stack traces.
- Light/dark themes meet WCAG AA contrast for text and controls.
- `svelte-check`, ESLint, Prettier, and the component tests pass.
- No hydration warnings; no browser-only API access during SSR.
- No dead buttons or fake data.

**Risks**

- Table virtualization plus variable row heights. Keep rows fixed-height in v1; expand details in a
  drawer.
- Svelte 5 runes in shared components: keep props typed and avoid hidden mutable module state.

**Size:** L

**Demo:** Browse 10k transactions, search "Amazon", filter to a month and an account, open a
transaction, copy the link.

---

## WI-4 — Service auth + deployment baseline

**Goal:** Make the app safe to run on the homelab VPS, connected to the shared Postgres, behind the
host Caddy.

**In scope**

- Single-user auth:
  - first-run password setup, Argon2id hash, no public registration
  - server-side sessions in `HttpOnly`, `Secure`, `SameSite=Lax` cookies
  - login/logout, session rotation, expiry, “remember me” policy
  - SvelteKit form-action CSRF protection plus API origin checks; login rate limiting/backoff;
    generic auth errors
- Caddy integration:
  - `{{host-2}}`, private-overlay-only, TLS via the existing DNS-01 challenge
  - `/api/*` → API on `127.0.0.1:{{api-port}}`; everything else → SvelteKit on `127.0.0.1:{{web-port}}`
  - neither container bound to `0.0.0.0`; Caddy is the only entry point
  - DNS-only `A` record `{{host-2}} → {{public-ip-1}}`
- Postgres connection:
  - dedicated application role and database; no test database on the database host
  - `postgres://{{db-user}}:{{db-password}}@{{db-host}}:5432/{{database}}`
  - `CREATE EXTENSION pg_trgm` in the app database
  - pool limits appropriate for a database host (`max` ~10), startup connectivity check
  - `/health` includes DB status
- Podman Quadlet deployment:
  - `{{container-unit-dir}}/hledger-web.network`
  - `{{container-unit-dir}}/hledger-web-app.container` (SvelteKit)
  - `{{container-unit-dir}}/hledger-web-api.container` (Fastify)
  - `{{app-dir}}/api.env` and `web.env` with mode 600 where secrets are present
  - `{{journal-dir}}` bind mount on the API container
  - `After=postgres.service`, `Requires=postgres.service`, restart policy, healthchecks
  - API image with pinned hledger 1.52.4; deploy manually until the a container registry deploy path is verified
- Secrets: no secrets in git/logs, documented permissions.
- Backups: `pg_dump -Fc {{database}}` plus the journal backup. The
  `{{host-3}}` is already live; verify it again after deployment. Do not rely on the
  existing Podman volume export for Postgres consistency or for the journal bind mount. Test a
  restore.
- Auth integration tests: unauthenticated API 401, CSRF rejection, session expiry, rate limit,
  secure cookie flags under HTTPS.

**Out of scope**

- OIDC/SSO via an OIDC provider and multi-user roles (post-v1).
- Public internet exposure; this hostname is private-overlay-only.
- Full hardening/performance release work (WI-14).

**Deliverables**

- Login/setup pages, SvelteKit `hooks.server.ts`, and API session middleware.
- The two Quadlet units, `api.env.example`/`web.env.example`, a network unit, and a Caddy site block.
- `docs/operations.md` updated with the real deploy, TLS, backup, and restore steps.
- Auth and deployment tests.

**Acceptance criteria**

- A fresh install prompts for a password; no page or API route except health/login is reachable
  without a session.
- Mutations without a valid CSRF token/origin are rejected.
- Login attempts are rate-limited; errors do not reveal whether a user exists.
- Cookies are `HttpOnly`, `Secure` under HTTPS, and `SameSite=Lax`.
- `systemctl start hledger-web-app hledger-web-api` connects to `{{internal-ip-1}}:5432` as `{{db-user}}`,
  mounts the journal, and serves `https://{{host-2}}`.
- Web and API ports are bound to `127.0.0.1` only, not the public interface.
- `/health` reports app, database, hledger, and journal status.
- A `pg_dump` + journal backup can be restored into a working instance using the documented steps.
- No bundled Postgres is required; the database host is used.

**Risks**

- Auth is easy to get subtly wrong. Keep session validation in both SvelteKit and the API; test
  cookie/CSRF behavior explicitly.
- Reverse-proxy headers are spoofable if trusted blindly. Only trust Caddy.
- The shared Postgres is a single point of failure for many services; do not restart it casually.
- The old React/Vite workflow still builds `{{host-1}}/wolfsblu/hledger-web` on pushes to `main`. The
  new app uses distinct image names; do not point Quadlets at the old image.
- The DNS record does not exist yet; certificate issuance blocks until it is added.

**Size:** M

**Demo:** Deploy the Quadlet behind Caddy, complete first-run setup, log in from a tailnet/LAN
device, and verify unauthenticated API access and direct port access are rejected.

---

## WI-5 — Reports + dashboard (read-only)

**Goal:** Correct, useful reports and charts that match hledger exactly.

**In scope**

- Report adapter for `incomestatement`, `balancesheet`, `balance`, `register`, `cashflow` using
  `-O csv`, with robust parsers and golden tests.
- Report cache keyed by generation + normalized args; in-memory LRU + `report_cache` in Postgres.
- Dashboard: net worth trend, income vs expenses, spending by category, recent transactions, cash
  flow summary. Use `balance -M` / `-H -M` / `incomestatement -M`.
- Reports pages: income statement, balance sheet, cash flow, register; date range presets; depth;
  compare previous period; table/chart toggle.
- Account detail page with balance history and register drill-down.
- Multi-commodity handling: per-commodity display or configured valuation; no invented FX.

**Out of scope**

- Budgets, forecasting, investment performance.
- The three-section GAAP cash flow statement (hledger's cashflow is cash-account flows; label it
  honestly).

**Deliverables**

- `/api/reports/*` endpoints with typed payloads.
- Dashboard and report pages.
- Golden fixtures asserting parsed values against hledger output.

**Acceptance criteria**

- Every displayed statement total equals the corresponding hledger CLI output for the fixture
  journals.
- Changing the date range or depth invalidates the cache correctly and never shows stale numbers.
- A cold report for a typical journal responds in < 500 ms; cached in < 50 ms.
- Mixed-commodity accounts do not produce a single misleading total; the UI explains the split.
- Charts are accessible (labels, table fallback) and colour-blind-safe.
- A journal parse error shows the last good report with a clear "stale" banner, not a blank page.

**Risks**

- Report CSV shapes differ between hledger versions and report modes. Pin formats and fail loudly
  on unexpected shapes.
- `cashflow` may be empty if the user has no Cash-typed accounts. Detect and explain, offer a cash
  account setting (WI-13).

**Size:** L

**Demo:** Dashboard shows net worth and spending; open the income statement for "last 6 months"
and reconcile a total with `hledger incomestatement`.

---

## WI-6 — Safe journal writer + transaction CRUD

**Goal:** Edit the ledger without risking data loss, with real conflict handling and undo.

**In scope**

- `JournalWriter`: serialized queue, cross-process lock, hash check, rotating backup, temp file +
  fsync + atomic rename (Windows retry), post-write `hledger check`/`print`, rollback on failure.
- Create transaction (append) and edit/delete by `tsourcepos`, verifying the fingerprint immediately
  before writing.
- Journal formatter for transactions/postings: dates, status, code, payee, comments, tags, amounts,
  commodities, costs, virtual postings, assertions. Property tests + hledger round-trip.
- Preserve CRLF/LF and unrelated formatting.
- Undo tokens for create/edit/delete; undo only if the file is unchanged, otherwise a clear
  conflict with backup path.
- UI: new transaction form, edit/delete actions, confirmation, optimistic update, toast with undo.
- Conflict UX: "Journal changed on disk" with reload/diff options.

**Out of scope**

- Bulk import (WI-8).
- Multi-user collaboration.

**Deliverables**

- `/api/transactions` POST/PATCH/DELETE with undo endpoints.
- Formatter module in `packages/core`.
- Integration tests with concurrent external edits and simulated failures.

**Acceptance criteria**

- A successful write increments the journal generation and the new transaction is immediately
  queryable.
- A simulated failure after rename restores the exact pre-write bytes.
- A concurrent external edit aborts the write with a conflict error; the journal is untouched.
- CRLF journals remain CRLF; Unicode payees and comments survive round-trip.
- Editing an amount produces a new public ID and preserves a `previous_id` link.
- Undo restores byte-identical content in the happy path; after an external edit it refuses and
  points to the backup.
- No partial writes or lost postings in any test.
- The UI never leaves the user without a recovery path.

**Risks**

- This is the highest data-loss risk in the product. Prefer conservative failure over clever
  recovery. Test on Windows specifically.

**Size:** L

**Demo:** Edit a transaction's category, undo it, then edit the journal externally and see the
conflict handled safely.

---

## WI-7 — CSV parsing + column mapping + preview

**Goal:** Ingest arbitrary bank CSVs correctly before adding any classification.

**In scope**

- Upload (drag/drop, file picker), size limits, store raw file in app data dir.
- Encoding detection (UTF-8/BOM, Windows-1252 fallback) with preview; never silently mangle.
- Delimiter/quote/header sniffing; preview first 20 rows.
- Column mapping UI: date, description, payee, memo, amount, debit, credit, currency, balance,
  external ID. Required-field validation with sample values.
- Date format detection with explicit ambiguity handling (never guess `01/02/2025` silently).
- Amount parsing: symbols, thousands separators, decimal comma, parentheses negatives, trailing
  minus, CR/DR suffixes; debit/credit sign convention confirmation.
- Mapping profiles keyed by header fingerprint + delimiter; auto-apply and edit.
- Row validation: skipped rows, malformed dates/amounts, empty descriptions; downloadable error
  list (in-app, not necessarily a file).
- Preview of parsed rows with source account selection.

**Out of scope**

- Classification (WI-9+).
- Commit to journal (WI-8).
- Dedup (WI-8).

**Deliverables**

- Import wizard steps 1–2 (Upload, Map) with a live preview.
- `/api/import/preview` (no journal writes).
- Fixtures for at least three bank formats (US comma, EU semicolon/decimal comma, tab-separated).

**Acceptance criteria**

- Each fixture maps and parses correctly, including quoted commas/newlines and Unicode.
- Ambiguous dates require an explicit format choice; the preview shows the interpreted date.
- Debit/credit sign convention is shown and confirmed; flipping it updates the preview.
- A mapping profile round-trips and auto-applies on a matching header.
- Bad rows are listed with row numbers and reasons; good rows are not blocked.
- No file is written to the journal in this work item.

**Risks**

- Bank formats are wildly inconsistent. Keep mapping manual-first with smart defaults; do not
  promise universal auto-detection.
- Encoding detection can be wrong. Make the preview and override obvious.

**Size:** L

**Demo:** Upload three different CSVs; map each; see correct parsed previews; save a profile.

---

## WI-8 — Import commit + dedup + history/undo

**Goal:** Commit reviewed rows to the journal safely, with duplicate detection and a real undo.

**In scope**

- Dedup:
  - exact fingerprint against journal and within the file
  - external transaction ID when available
  - fuzzy duplicate candidates (same amount, date ±1 day, similar description) flagged for review
  - balance-column continuity check when present
- Import batch model: raw file hash, mapping, source account, row statuses, counts, journal offset,
  pre/post hash.
- Generate journal text for approved rows; append atomically via `JournalWriter` with a block
  marker (`; hledger-web import {{batch-id}} ...`).
- Import history page: batches, counts, link to created transactions, undo.
- Undo: remove the unchanged block; otherwise refuse and show diff/backup.
- Import summary: in/out totals, ready/duplicate/skipped counts.

**Out of scope**

- Classification suggestions (WI-9+). Rows get a manually chosen/default account here.
- Rules export.

**Deliverables**

- `/api/import/commit`, `/api/import/batches`, `/api/import/batches/:id/undo`.
- Import history UI.
- Integration tests for exact/fuzzy dedup and undo.

**Acceptance criteria**

- Re-importing the same file imports zero rows and says why.
- A row that only differs by date ±1 day is flagged as a possible duplicate, not silently skipped.
- Committed transactions are valid hledger and immediately searchable.
- Undo restores the journal byte-for-byte in the happy path.
- Undo after an external edit refuses safely with a clear explanation.
- A mid-import failure leaves the journal unchanged.
- Batch counts match the actual created transactions.

**Risks**

- Fuzzy dedup can produce false positives. Always require a human decision for fuzzy matches.
- Journal block markers are visible. Keep them as comments and document them; offer a setting to
  omit them if the user prefers, at the cost of harder undo.

**Size:** L

**Demo:** Import a CSV twice; second time zero new rows. Undo the first import and verify the
journal is identical.

---

## WI-9 — Classifier v1: normalisation + exact merchant + rules

**Goal:** Ship the first useful, explainable suggestions without fuzzy matching yet.

**In scope**

- Training set builder from indexed transactions (source/counter pairing, direction, splits
  excluded, transfers excluded).
- Merchant normalisation pipeline + alias table (manual editing; no auto-merge).
- Exact merchant map with recency decay and correction weights.
- User rules: contains/regex/amount/source account; priority; test endpoint; apply/export.
- Suggestion API for a batch of rows: account, confidence, evidence, alternatives.
- Feedback persistence: accept/correct/skip; immediate merchant-map update.
- Cold-start behavior: `uncategorized` + low confidence when there is no signal.
- Backtest harness v1 (expanding window) with seen/unseen metrics.

**Out of scope**

- Fuzzy kNN (WI-10).
- Review UI (WI-11).
- Calibrated probabilities beyond simple heuristics (WI-10).

**Deliverables**

- `/api/classify/suggest` (batch).
- `/api/classify/feedback`.
- `/api/rules` CRUD + `/api/rules/test`.
- `pnpm classify:benchmark` command with a markdown report.

**Acceptance criteria**

- A correction changes the next suggestion for the same merchant deterministically.
- Rules take precedence over learned mappings; a disabled rule has no effect.
- The training set excludes transfers, opening balances, and splits (with counts logged).
- Direction is correct for asset and liability source accounts (unit tests for credit cards).
- Benchmark reports top-1/top-3 by seen/unseen merchant and the exact/fuzzy/rule baselines.
- Suggestions are < 20 ms/row for 10k examples.
- No data leaves your infrastructure; no third-party calls.

**Risks**

- Merchant normalisation can over-strip brand tokens. Keep a conservative default and a debug view
  showing raw → normalised.
- Users may correct a merchant inconsistently. The confidence must reflect disagreement.

**Size:** L

**Demo:** Import a synthetic history, correct a merchant once, see the next row for that merchant
suggest the corrected account with evidence.

---

## WI-10 — Classifier v2: fuzzy kNN + confidence + special cases

**Goal:** Handle merchant variants and ambiguous cases, with calibrated confidence and measured
quality.

**In scope**

- TF-IDF/character n-gram fuzzy neighbours; top-k voting with recency, source-account and amount
  weighting.
- Direction/account-type candidate filtering; account prior fallback.
- Confidence calibration (isotonic or monotonic lookup) on a time-split validation set; bands and
  thresholds.
- Special cases: transfers (opposite amount ±3 days), credit-card payments, ATM/cash, refunds,
  split-merchant note.
- Expanded benchmark: per-bucket metrics, precision@high, Brier score, automation simulation.
- Model versioning; store features/scores for replay and debugging.
- Optional: a debug endpoint that shows the full scoring breakdown for one description.

**Out of scope**

- Embeddings (post-v1, gated on benchmark).
- Full split prediction.
- Auto-posting without review.

**Deliverables**

- Updated classifier with fuzzy layer and calibration table.
- `docs/benchmarks/classifier-v2.md`.
- Unit tests for special cases and calibration.

**Acceptance criteria**

- On the chosen evaluation dataset, fuzzy matching improves top-1 on unseen/1-example merchants
  over exact-only; if it does not, document why and keep it off by default.
- Precision at high confidence meets the agreed threshold (target ≥ 97%); otherwise lower the band
  or improve features.
- Confidence bands are monotonic and calibrated (reliability plot included).
- Transfer detection has a low false-positive rate on the fixture set; ambiguous matches are shown
  as candidates, not asserted.
- ATM/cash suggestions never masquerade as expenses.
- The benchmark is reproducible and committed with the dataset hash (not the data itself, if
  private).
- No regression on the exact-merchant baseline.

**Risks**

- Fuzzy matching can confidently confuse similar brands (e.g. `UBER` vs `UBER EATS`). Use token
  boundaries and keep alternatives visible.
- Calibration on a small dataset is noisy. Report confidence intervals and avoid overfitting the
  thresholds.

**Size:** L

**Demo:** Show suggestions for three variants of the same merchant, a transfer, and an ATM
withdrawal; open the benchmark report.

---

## WI-11 — Import review UX (the hero flow)

**Goal:** Make reviewing 100 imported rows fast, clear, and pleasant.

**In scope**

- Review table grouped by merchant, with expandable rows.
- Columns: date, raw description, amount, suggested account, confidence pill, evidence, actions.
- Confidence bands, filters (needs review / high confidence / duplicates / skipped), bulk accept.
- Keyboard-first review: j/k, Enter accept, 1–9 choose alternative, s skip, e edit, u undo,
  ? shortcuts.
- Inline account picker with search and recent accounts; "apply to all from this merchant";
  "create rule from this".
- Evidence popover: why this suggestion, top similar transactions, rule match, transfer match.
- Duplicate review: side-by-side with the existing transaction; keep/skip.
- Progress and summary: ready/review/duplicates, in/out totals; commit action with confirmation.
- Optimistic updates, undo toast, and a clear post-commit summary.
- Empty state when there is nothing to review; error state when classification fails.

**Out of scope**

- Auto-commit.
- Split editing (can link to the transaction editor).
- Full mobile optimization (responsive enough to review, desktop-first).

**Deliverables**

- Import wizard step 3 (Review) and step 4 (Done).
- Playwright E2E for a 100-row import, including corrections and undo.

**Acceptance criteria**

- A 100-row import with 80 high-confidence rows can be completed in under 10 clicks (bulk accept +
  commit), while still allowing review.
- Every suggestion shows evidence and at least one alternative when available.
- Correcting a row updates the merchant group and the learner immediately.
- Duplicates are never silently dropped; the user sees why and decides.
- Keyboard-only review is possible end-to-end.
- Undo after commit restores the journal and the transaction list.
- The screen remains responsive with 500 rows (virtualize if needed).
- No fake progress bars or indeterminate spinners without context.

**Risks**

- Too much information per row. Default to a clean row; evidence lives in a popover.
- Bulk accept can hide mistakes. Show the high-confidence filter explicitly and keep undo.

**Size:** L

**Demo:** Import a month of transactions, accept the high-confidence group, review the rest with
the keyboard, commit, and undo.

---

## WI-12 — Learning loop + rules management

**Goal:** Make the system's learning visible, controllable, and portable.

**In scope**

- Rules page: list, create, edit, enable/disable, reorder by priority, test against a description,
  show conflicts.
- Learned merchant aliases: view, merge, split, delete; show example counts and last seen.
- Accuracy dashboard: suggestions accepted unchanged, corrections, coverage, per-merchant problem
  list, trend over time.
- Export rules to hledger `.csv.rules` syntax; validate with `hledger import --dry-run` on a sample
  CSV.
- Import rules from an existing `.rules` file (read-only or converted, with explicit confirmation).
- Recalibration/retraining job (manual + scheduled) with a report and model version bump.
- Delete/reset learning data; explain what will change.
- Feedback audit log.

**Out of scope**

- Collaborative/shared rules.
- A full rule DSL beyond what hledger supports.

**Deliverables**

- Rules and learning pages.
- `/api/rules/export`, `/api/learning/*`, `/api/learning/accuracy`.
- Export fixture validated against `hledger import --dry-run`.

**Acceptance criteria**

- Exported rules produce the same counter-accounts as the app for a fixture CSV.
- Reordering rules changes precedence deterministically; conflicts are flagged before saving.
- Merging aliases updates future suggestions and search grouping; splitting reverses it.
- The accuracy dashboard uses real stored feedback, not synthetic numbers.
- Resetting learning removes examples/aliases but preserves the journal and user rules.
- A recalibration run produces a new model version and a before/after metric report.

**Risks**

- Exporting rules with different semantics than the app creates drift. Use one internal rule model
  and generate hledger syntax from it; test the round-trip.
- Accuracy metrics can be gamed by skipped rows. Define denominators explicitly.

**Size:** M

**Demo:** Create a rule, see it win over the learner, export to `.rules`, and verify with
`hledger import --dry-run`; merge two merchant aliases.

---

## WI-13 — Onboarding + settings + polish

**Goal:** A new user can go from zero to a first successful import without reading docs.

**In scope**

- First-run wizard:
  - choose/detect journal path, validate with hledger, show stats
  - optional demo journal/sample data
  - account types/cash accounts review
  - primary currency and report settings
  - import first CSV (or skip)
- Settings: journal path, import destination, cash accounts, report commodity/valuation, date
  format, theme, backups/restore, data directory, reset learning, about/version.
- Empty states across dashboard, transactions, reports, import, rules.
- Error surfaces: hledger missing, journal not found, parse error with context, permission denied,
  disk full, lock conflict.
- Accessibility pass: focus management, labels, contrast, reduced motion, chart alternatives.
- Responsive pass for dashboard/transactions/review at 1280px and tablet; document desktop-first.
- Copy pass: consistent terminology ("transaction", "account", "category" mapping), no jargon
  leakage.
- Loading skeletons and optimistic interactions; no layout shift.

**Out of scope**

- Mobile-native app.
- Hosted onboarding, accounts, billing.

**Deliverables**

- Onboarding flow + settings pages.
- A seeded demo mode that can be reset.
- Accessibility checklist and Playwright tests for the main flows.

**Acceptance criteria**

- A new user with an existing journal reaches a working dashboard in under 2 minutes.
- A new user with a CSV reaches a committed import in under 5 minutes using the wizard.
- Every error state offers a next action; no dead ends.
- Keyboard focus is visible and logical; dialogs trap and restore focus.
- Charts have a table/text alternative; colour is not the only signal.
- The app is usable at 1280×800 without horizontal scrolling for core flows.
- No placeholder text, fake numbers, or "coming soon" dead links in shipped screens.

**Risks**

- Onboarding can become a survey. Keep it to the minimum needed to render the app; allow skipping.

**Size:** M

**Demo:** Delete the app data dir, start fresh, connect the example journal, and import a CSV
without touching the CLI.

---

## WI-14 — Hardening + packaging + release

**Goal:** Make it safe and boring to run, install, and upgrade.

**In scope**

- Security review of the WI-4 auth/session/CSRF implementation; optional OIDC/forward-auth
  integration (an OIDC or forward-auth provider) if desired; CSP, security headers, upload validation,
  path restrictions, dependency audit.
- Postgres migrations with pre-migration backup; schema version check; migration rollback drill.
- Backup/restore UI and documented recovery procedure for Postgres + journal. Add a logical
  `pg_dump` for app state and a journal backup; the existing Podman volume export is not sufficient.
- Docker image with pinned hledger; Podman Quadlet wired to the existing Postgres and journal bind
  mount; Caddy site block; healthcheck.
- Private registry auth and `podman auto-update` fixed, or explicitly disabled with a manual deploy
  procedure. Do not leave a failing auto-update service in the release path.
- One-command local run and a documented manual install.
- Performance budgets enforced in CI (seed 10k/20k journals, local and LAN Postgres).
- Cross-platform CI: Linux production target; Windows/macOS for formatter, CLI, and file-safety
  tests; hledger version matrix.
- E2E suite green; flaky test quarantine policy.
- Documentation: install, configuration, data safety, import workflow, classifier behavior,
  troubleshooting, license notices.
- Release checklist and changelog.

**Out of scope**

- Multi-user/hosted mode.
- Auto-update mechanism.

**Deliverables**

- Tagged release + OCI image.
- `docs/install.md`, `docs/troubleshooting.md`, `docs/data-safety.md`.
- CI performance and E2E jobs.

**Acceptance criteria**

- The Podman Quadlet unit starts with the mounted journal and the existing Postgres on a clean host.
- Unauthenticated requests are rejected; TLS/reverse-proxy setup is documented and works.
- A failed migration restores the pre-migration state.
- Corrupted derived index tables can be dropped and rebuilt while app state and the journal are
  untouched.
- 10k sync and 20k search budgets pass in CI, including LAN Postgres latency.
- E2E covers onboarding, login, browse/search, edit/undo, import/review/commit/undo.
- License notices for hledger (GPL) and any bundled dependencies are present.
- A new contributor can run the app from the README in under 10 minutes.

**Risks**

- Packaging hledger on Windows/macOS/Linux is the messiest part. Prefer user-provided hledger for
  local installs; bundle only in Docker with clear notices.

**Size:** M

---

## Post-v1 candidates

These are explicitly **not** in the first release. Evaluate after the core loop is solid.

- **Transfer detection + recurring insights (WI-15):** subscriptions, recurring bills, duplicate
  detection across accounts, "price increased" alerts. High value, but needs clean transfer
  handling first.
- **Embeddings experiment (WI-16):** local model, unseen-merchant feature, gated by the benchmark.
  Only if WI-10 shows a real gap.
- **Split prediction:** learn multi-account splits for supermarkets.
- **Budgeting/goals:** a separate product surface; do not bolt on.
- **Bank API integrations:** privacy and maintenance burden; CSV first.
- **Desktop wrapper (Tauri):** only if local web deployment proves awkward.
- **Public API / mobile client:** only after stable IDs and auth.

---

## Definition of done (every work item)

- [ ] Scope from this document is implemented; out-of-scope items are not.
- [ ] Unit and integration tests cover the new behavior, including failure paths.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` pass against a dedicated Postgres test database.
- [ ] Any schema change has a Drizzle migration and a tested down/restore path.
- [ ] The app starts from a clean checkout and the demo script works.
- [ ] No data-loss or money-rounding regression; fixtures unchanged unless intentionally updated.
- [ ] Docs updated: this roadmap status, relevant architecture/classification notes, and any new
      ADR.
- [ ] Commit is focused and has a clear message. Do not mix unrelated refactors.
- [ ] The next work item can start without re-discovering context.

## Session protocol

1. Read `README.md`, `docs/architecture.md`, `docs/classification.md`, `docs/operations.md`, and the
   current work item.
2. Set `DATABASE_URL` to the dev database, run migrations, run the test suite, and start the app;
   confirm the baseline is green.
3. Create a branch named `wi-XX-short-title`.
4. Implement only the work item. If a design assumption breaks, update the doc/ADR first.
5. Add tests and fixtures, run the demo script, update the roadmap checkbox/status.
6. Commit. Leave the working tree clean.

## Open decisions (resolve before or during WI-0)

1. **License:** AGPL-3.0 (matches hledger ecosystem, allows code reuse) vs proprietary (do not copy
   AGPL code; be careful bundling hledger). Recommendation: AGPL-3.0.
2. **Deployment:** resolved — self-hosted homelab service next to the existing Postgres, single-user
   v1, behind a reverse proxy with TLS. Multi-user/hosted is a separate architecture.
3. **Journal writing:** is editing existing transactions required in v1? Recommendation: yes,
   because the learning loop depends on correcting existing transactions. If not, WI-6 can be
   narrowed to create-only and corrections happen in the import review only.
4. **Primary currency / multi-commodity:** does the user expect a single net-worth number across
   currencies? Recommendation: no invented FX; per-commodity or explicit valuation.
5. **Benchmark data:** can we use an anonymised real journal and 2–3 real bank CSVs for WI-0/WI-10?
   Even a locally-run benchmark with only aggregate metrics shared is enough.
6. **hledger version support:** pin a tested version (e.g. 1.52.x) and support a small range.
7. **Product name/branding:** "hledger-web" collides with the official hledger web UI. Pick a
   distinct name before release.
8. **Database:** resolved — use the existing Postgres. No SQLite fallback, no dual-database
   abstraction. App DB `{{database}}`, no test DB on the production host, role `{{db-user}}` via
   `{{internal-ip-1}}:5432`.
9. **Hostname/DNS:** resolved — `{{host-2}}`, private-overlay-only (`{{public-ip-1}}`), public proxy
   disabled.
10. **Auth:** resolved — built-in single-user password for v1; an OIDC provider can be added later.
11. **Image path/registry:** resolved — a public container registry. New images
    `{{registry}}/{{org}}/hledger-web-app` and `{{registry}}/{{org}}/hledger-web-api`; do not reuse the old
    `hledger-web` image.
12. **DB provisioning:** resolved and provisioned — `{{db-user}}` role and `{{database}}` with `pg_trgm` 1.6,
    generated credentials in `{{app-dir}}/api.env` (mode 600). No test database on the shared
    instance.
13. **Frontend:** resolved — new SvelteKit 3 + Svelte 5 app in `web/`; the old React/Vite project is
    ignored and left untouched.
14. **Journal storage:** resolved — local working copy at `{{journal-dir}}`, off-host backup
    backup via `{{host-3}}`. The network mount is not a live journal; do not edit it
    expecting the app to see changes.
