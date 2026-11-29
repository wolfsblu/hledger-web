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

On Windows with Podman, `127.0.0.1` may not reach a container port. Use the Podman machine IP
(`wsl -d podman-machine-default -- ip -4 addr show eth0`) in `DATABASE_URL`; Docker Desktop can use
`127.0.0.1`. Never point this at the shared homelab database for tests.
