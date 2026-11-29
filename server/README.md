# @hledger-web/server

Fastify API for the new SvelteKit hledger UI. It owns the Postgres read model, hledger CLI
integration, journal writes, and classification.

```sh
cp .env.example .env
pnpm db:generate
pnpm db:migrate
pnpm dev
```

Health: `GET http://127.0.0.1:8080/health`.

The journal path and hledger binary are configurable with `HLEDGER_FILE` and `HLEDGER_BIN`.
Journal watching defaults to the journal file's directory; `HLEDGER_WATCH_DIR` overrides it. The
service refuses to watch `/mnt/documents` (the rclone archive is not a live journal).

On Windows with Podman, `127.0.0.1` may not reach a container port. Use the Podman machine IP
(`wsl -d podman-machine-default -- ip -4 addr show eth0`) in `DATABASE_URL`; Docker Desktop can use
`127.0.0.1`. Never point this at the shared homelab database for tests.

## Read API (WI-1)

| Endpoint                       | Purpose                                                            |
| ------------------------------ | ------------------------------------------------------------------ |
| `GET /api/v1/journal/status`   | Generation, last good sync, counts, last hledger error             |
| `POST /api/v1/journal/sync`    | Request a manual sync (202; coalesced if one is running)           |
| `GET /api/v1/transactions`     | Cursor-paginated list with date/account/text/status/amount filters |
| `GET /api/v1/transactions/:id` | One transaction with postings                                      |
| `GET /api/v1/accounts`         | Flat account list with hledger types                               |
| `GET /api/v1/accounts/tree`    | Nested tree, including synthesised parents                         |
| `GET /api/v1/meta`             | Payees, tags, commodities, cached hledger version                  |
| `GET /api/v1/events`           | SSE: `journal:status` and `journal:updated`                        |

`POST /api/v1/journal/sync` is open by default. Set `SYNC_TOKEN` to require an `X-Sync-Token`
header until the WI-4 auth layer replaces this guard.

Query notes: `account` matches the exact account or any descendant. `minAmount`/`maxAmount` match
any posting with a signed `quantity_num` (optionally restricted by `commodity`). Amount sorting uses
the largest absolute posting amount as a deterministic representative; it never sums mixed
commodities. Pagination is keyset-based on `(sort value, id)`.

## Journal sync

- `hledger files`, `hledger print -O csv`, and `hledger accounts --types` are the inputs.
- CSV is the primary index; `hledger print -O json` runs in the background for tags, comments, and
  source ranges. Source ranges are not trusted for edits until the fingerprint is re-verified.
- A combined SHA-256 over every journal/include file drives change detection. mtime is informational
  only.
- A full rebuild is one Postgres transaction with `TRUNCATE` + `COPY`; the generation only advances
  after commit. Parse errors keep the previous generation and write `journal_state.last_error`.
- Sync is single-flight in-process and across instances via
  `pg_try_advisory_lock(hashtext('hledger-web:journal-sync'))`.
- `NOTIFY journal_updated, '<generation>'` is published after commit and forwarded as SSE.
- The sync timeline is appended as JSONL to `<HLEDGER_WEB_DATA_DIR>/journal-sync.log`.

## Benchmarks

```sh
BENCH_JOURNAL=/path/to/main.ledger pnpm bench:sync
```

The script refuses a non-test database unless `ALLOW_BENCH_DB=1`. See
[`docs/benchmarks/wi-1.md`](../docs/benchmarks/wi-1.md).
