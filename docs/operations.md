> **Sanitized public operations guide.**
>
> Exact hostnames, IP addresses, credentials, resource sizes, provider details, paths, and
> service-specific topology live in a private operations runbook. This public copy keeps the
> procedures and design constraints without the deployment's identifying values.

# Operations — self-hosted deployment

This is the public runbook for running hledger-web on a single Linux host. It describes the shape of
the deployment and the procedures to reproduce it. Use placeholders; never commit real values.

## Deployment shape

- One Linux host with a container runtime (Podman with Quadlet units is the reference setup).
- Caddy (or another reverse proxy) terminates TLS and proxies only to loopback ports.
- PostgreSQL stores the rebuildable read model and app state.
- Two app containers: the SvelteKit web process and the Fastify API.
- The API is internal; the web process is the only app surface exposed through the proxy.
- A private overlay network (WireGuard, a mesh VPN, or similar) is the default access path for a
  finance tool. Public exposure is optional and should be deliberate.
- The journal is a local working copy owned by the operator, with an off-host backup. The journal
  remains the source of truth.

Replace every `{{...}}` placeholder below with values from the private runbook.

## Host preparation

- Use a supported Linux distribution and keep it patched.
- Create a dedicated service account for the app; do not run application containers as root unless
  the container runtime requires it.
- Size the host for PostgreSQL, the proxy, both app containers, and backup headroom. Leave free
  disk for database growth, journal history, and restores.
- Put the app data, journal, and backups on separate directories or volumes so a full disk does not
  corrupt the journal.
- Restrict inbound traffic to the proxy and the private overlay. Do not expose PostgreSQL to the
  internet.
- Keep time synchronization enabled. TLS and token validation depend on correct clocks.

Reference layout:

```text
{{app-dir}}/
  api.env                 # mode 600; database URL, session secret, journal path
  web.env                 # API origin and public origin
  journal/                # live journal and include files
  data/                   # app state, uploads, diagnostics
  backups/                # local staging only; copy off-host
{{container-unit-dir}}/
  hledger-web.network
  hledger-web-app.container
  hledger-web-api.container
{{proxy-config-dir}}/
  ledger.example.com.caddyfile
```

The env files contain secrets and must never be committed. Keep them mode `600` and owned by the
service account.

## PostgreSQL

Use a dedicated least-privilege role and database. Do not reuse a superuser, a shared application
role, or another service's credentials.

Recommended baseline:

- Role `{{db-user}}` with `LOGIN`, no `SUPERUSER`, no `CREATEDB`, no `CREATEROLE`.
- Database `{{database}}` owned by `{{db-user}}`, UTF8.
- Require `scram-sha-256` for TCP connections. Do not rely on socket trust for remote access.
- Install only the extensions the app needs (for example `pg_trgm` for fuzzy search).
- Back up the database separately from the journal; the read model is rebuildable, app state is not.
- Do not create a test database on the production host. Use a disposable local database or the CI
  service container.

Connection template:

```text
postgres://{{db-user}}:{{db-password}}@{{db-host}}:5432/{{database}}
```

Provisioning template:

```sh
podman exec {{postgres-container}} psql -U {{admin-user}} \
  -c "CREATE ROLE {{db-user}} LOGIN PASSWORD '{{db-password}}';"

podman exec {{postgres-container}} psql -U {{admin-user}} \
  -c "CREATE DATABASE {{database}} OWNER {{db-user}};"

podman exec {{postgres-container}} psql -U {{admin-user}} -d {{database}} \
  -c "CREATE EXTENSION IF NOT EXISTS pg_trgm;"
```

The database host must be reachable from the API container. Prefer a stable service name or a
private network address over a container IP, which changes across restarts.

## Application containers

Run the web and API as two containers on a dedicated network. Only the proxy should be able to reach
the API. The web container can be bound to loopback for the proxy.

Example env contract:

```dotenv
# api.env (mode 600)
DATABASE_URL=postgres://{{db-user}}:{{db-password}}@{{db-host}}:5432/{{database}}
SESSION_SECRET={{generate-a-random-session-secret}}
HLEDGER_FILE=/data/{{journal-file}}
API_URL=http://hledger-web-api:8080

# web.env
API_URL=http://hledger-web-api:8080
PUBLIC_API_BASE={{public-origin}}
ORIGIN={{public-origin}}
```

Generate secrets with a cryptographic RNG, for example:

```sh
openssl rand -hex 32
```

Do not reuse the database password as the session secret. Rotate both independently.

Operational requirements:

- Mount the journal read-only if the deployment is read-only; mount app data read-write.
- Set a restart policy and a health check for both containers.
- Run the API as a non-root user when the image supports it.
- Pin image tags or digests; do not deploy floating `latest` tags.
- Log to the container runtime or a collector; keep the journal sync log for diagnostics.

## Journal storage

The journal is the source of truth. The app's database is a rebuildable index plus app state.

- Keep a local working copy on the host. Do not edit a network mount behind the app's back.
- Back up the journal off-host on a schedule. Keep multiple generations and test restores.
- Do not rely on inotify, mtimes, atomic rename, or locking over a network mount. If two-way editing
  is ever required, use a sync worker with hash-based conflict detection.
- The API watches the journal and every include file it reports. A file outside the allowed journal
  directory must abort the sync rather than touch the archive.
- Append sync diagnostics (file, hash, duration, counts, generation, error) to a local log. This is
  diagnostic history, not the read model.
- If year-end files are added, include them from a top-level journal so reports cover full history.

## Reverse proxy and DNS

Terminate TLS at the proxy. Keep the app containers off the public interface.

- Use a dedicated hostname such as `ledger.example.com`.
- Prefer DNS-01 for certificates when the host is private or behind an overlay network. Any
  DNS-01-capable provider can be used; keep API tokens in the proxy's secret store.
- Proxy `/api/*` to the API loopback port and everything else to the web loopback port.
- Bind the app containers to loopback only. The proxy is the only entry point.
- If the app is private, make the DNS record point at the overlay address and disable public
  proxying. Only overlay clients should reach it.

Example site block:

```caddyfile
ledger.example.com {
    encode zstd gzip

    handle /api/* {
        reverse_proxy 127.0.0.1:{{api-port}}
    }

    handle {
        reverse_proxy 127.0.0.1:{{web-port}}
    }
}
```

Authentication is single-user by default. Add an OIDC provider only if you need shared accounts or
SSO.

## Backups and restore

- Back up PostgreSQL with a consistent dump, not a live file copy.
- Back up the journal and app data separately; they have different retention needs.
- Encrypt off-host backups and restrict access to the backup account.
- Keep at least one restore drill per release. A backup you have not restored is not a backup.
- Store backup credentials outside the repository.

Minimum restore test:

1. Restore the journal into a clean directory.
2. Restore the database into a disposable instance.
3. Point a staging API at both and run `hledger check`.
4. Verify transaction counts, account counts, and one known report.
5. Discard the staging stack.

## Upgrades and rollback

1. Take a database dump and journal snapshot.
2. Pull the pinned image tags.
3. Run migrations against a staging copy first.
4. Start the API, wait for health, then start the web process.
5. Verify the journal status and a small register query.
6. If anything fails, roll back the images and restore the database snapshot. The journal is
   append-only from the app's perspective; never restore an older journal over newer edits.

## Observability

- Expose a health endpoint that checks the database, hledger binary, and journal state.
- Surface journal sync state in the UI and on the status bar.
- Alert on repeated sync failures, stale generations, full disks, and failed backups.
- Keep proxy access logs and authentication logs for the retention period required by your policy.

## Security checklist

- [ ] Env files are mode `600` and excluded from git.
- [ ] Database uses a dedicated least-privilege role.
- [ ] PostgreSQL is not reachable from the public internet.
- [ ] The proxy is the only public entry point.
- [ ] Session secret and database password are unique and rotated independently.
- [ ] Backups are encrypted and access-controlled.
- [ ] No hostnames, IPs, credentials, or internal topology are committed to the public repository.
- [ ] The private operations runbook is the source of truth for exact values.

## Related documentation

- [Architecture](architecture.md) — system boundaries and data flow
- [Design system](design-system.md) — the web workbench UI
- [Roadmap](roadmap.md) — work item sequencing
