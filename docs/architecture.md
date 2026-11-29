> **Public architecture overview.**
>
> Deployment-specific addresses, credentials, provider details, resource sizes, and exact topology
> live in the private operations runbook. This document describes the system boundaries and data
> flow that are safe to publish.

# Architecture

hledger-web is a self-hosted interface for a plain-text hledger journal. The journal remains the
source of truth; the application builds a rebuildable read model so the register, accounts, and
search can be fast without changing how the books are kept.

The active application is the SvelteKit app in `web/` with the Fastify API in `server/`. The legacy
React/Vite tree in `src/` is intentionally ignored.

## System context

```text
Browser
  │  HTTPS
  ▼
Reverse proxy ──► SvelteKit web (SSR + same-origin /api proxy)
                    │
                    ▼
                 Fastify API
                    │
        ┌───────────┼────────────┐
        ▼           ▼            ▼
   PostgreSQL   hledger CLI   Journal files
   read model   (accounting   (source of truth,
   + app state   engine)       local working copy)
```

- **Journal files** are owned by the operator and remain the canonical books.
- **hledger CLI** is the accounting engine. The app does not reimplement double-entry arithmetic.
- **PostgreSQL** holds a rebuildable read model plus app state such as saved views.
- **Fastify API** runs sync, search, queries, and SSE.
- **SvelteKit web** renders the workbench and proxies browser calls to the API.

Only the web process should be exposed through the reverse proxy. The API, database, and journal are
private. See [operations](operations.md) for the deployment shape.

## Trust boundaries

| Boundary       | Rule                                                                            |
| -------------- | ------------------------------------------------------------------------------- |
| Browser → web  | Single-user auth (roadmap WI-4), secure cookies, CSRF protection, origin checks |
| Web → API      | Private network; the API is not a public surface                                |
| API → database | Dedicated least-privilege role; no public database port                         |
| API → journal  | Local working copy; read-only in the current slice                              |
| Secrets        | Environment files or a secret store; never in git or logs                       |

The current slice is read-only from the UI. Journal writes, imports, and the learning classifier are
roadmap work items and must preserve the same boundary rules.

## Read model

The sync pipeline turns journal files into queryable rows:

1. Discover the journal and every include file reported by hledger.
2. Fingerprint the files and detect changes.
3. Run hledger to emit normalized transactions and postings (CSV is the primary index format; JSON
   is used for enrichment such as tags, comments, and source ranges).
4. Upsert the read model in a PostgreSQL transaction.
5. Advance a generation counter and publish `journal:updated`.
6. Keep the previous good generation available when parsing fails.

Core entities:

- **journal state** — path, hash, state, generation, last success/error, counts.
- **transactions** — date, status, description, payee, code, comment, source range, import metadata.
- **postings** — account, signed decimal amount, commodity, direction, status, tags.
- **accounts** — normalized hierarchy with type and first/last seen dates.
- **search documents** — text plus `tsvector` and trigram indexes for fuzzy search and facets.
- **saved views** — named filter sets stored in app state.

Money is carried as exact decimal strings with a commodity. Floating-point arithmetic is not used
for balances, comparisons, or display formatting.

## Sync and failure behavior

- Sync is serialized; a second request is coalesced or rejected rather than running concurrently.
- Parse errors do not destroy the last good read model. The UI surfaces the error and the generation
  that is still being served.
- Every include file is watched. A file outside the allowed journal directory aborts the sync rather
  than being indexed.
- A diagnostic log records file hashes, duration, counts, generation, and errors.
- The read model can be rebuilt from the journal; app state such as saved views must be backed up
  separately.

## API surface

The API is versioned under `/api/v1` and validated at the edge with shared Zod contracts:

| Area         | Endpoints                                                           |
| ------------ | ------------------------------------------------------------------- |
| Journal      | status and server-sent events (`journal:status`, `journal:updated`) |
| Transactions | keyset-paginated list, single transaction, filters                  |
| Accounts     | normalized tree                                                     |
| Metadata     | payees, tags, commodities, hledger version                          |
| Search       | facets for account, payee, tag, status, commodity, date range       |
| Saved views  | create, list, rename, delete                                        |
| Health       | database, hledger, journal state                                    |

List queries are cursor-based rather than offset-based. The web client sends the same filter
parameters that live in the URL, so deep links, refresh, back/forward, and saved views all describe
the same state.

## Web architecture

- SvelteKit routes: `/` overview, `/transactions` register, `/accounts` chart of accounts,
  `/settings` workbench configuration.
- Server loads fetch the API privately through `API_URL`. Browser mutations use same-origin `/api`.
- Filters are URL-owned. The register keeps a reserved chip strip so filtering never shifts the
  table.
- The register virtualizes fixed-height rows and loads additional pages with a keyset cursor.
- The layout owns the journal status, saved views, account tree, metadata, and command palette.
- SSE refreshes invalidate the current route without dropping filters or the selected transaction.
- The UI is documented in the [design system](design-system.md).

## Security model

- Single-user authentication, server-side sessions, secure cookies, CSRF protection, and origin
  checks are the planned baseline (WI-4).
- The API is private. The reverse proxy is the only public entry point.
- The database role is least-privilege and separate from any shared administration role.
- Secrets are supplied through environment files or a secret store with restrictive permissions.
- Costly or destructive operations require explicit user action; the read-only slice never writes
  to the journal.

## Performance

- CSV is the primary index feed; JSON is enrichment.
- Keyset pagination avoids large offsets.
- The register renders only the visible row window.
- Search uses PostgreSQL full-text and trigram indexes.
- The browser test suite covers deep links, filtering, saved views, SSE refresh, and responsive
  layout.

Benchmarks and historical measurements are in [`benchmarks/`](benchmarks/).

## Boundaries and non-goals

- No multi-tenant hosting in v1.
- No bank aggregation, trading, or invented FX.
- No journal writes from the browser in the current slice.
- No reimplementation of hledger's accounting rules.
- No sensitive deployment values in the public repository.

## Related documentation

- [Operations](operations.md) — public deployment runbook
- [Roadmap](roadmap.md) — work item sequencing
- [Classification](classification.md) — importer/classifier design
- [Design system](design-system.md) — the web workbench UI
- [Benchmarks](benchmarks/) — performance measurements
