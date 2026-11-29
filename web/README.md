# @hledger-web/web

SvelteKit 3 + Svelte 5 frontend for hledger-web.

```sh
cp .env.example .env
pnpm dev
```

The dev server proxies `/api` to the Fastify API (`API_URL`, default `http://127.0.0.1:8080`).

Conventions: Svelte 5 runes, server `load` functions for page data, form actions for mutations,
URL search params for filters, and `adapter-node` for deployment. The legacy React app in the
repository root is not used.
