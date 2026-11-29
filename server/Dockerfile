# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS build

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

WORKDIR /repo
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages ./packages
COPY server ./server

RUN pnpm install --frozen-lockfile --filter @hledger-web/server...
RUN pnpm --filter @hledger-web/server build

FROM node:22-bookworm-slim AS deps

WORKDIR /app
COPY server/package.json ./package.json
RUN node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));delete p.devDependencies;delete p.dependencies['@hledger-web/contracts'];delete p.dependencies['@hledger-web/core'];fs.writeFileSync('package.json',JSON.stringify(p,null,2));" \
	&& npm install --omit=dev

FROM node:22-bookworm-slim AS runtime

ARG HLEDGER_VERSION=1.52.4
RUN apt-get update \
	&& apt-get install -y --no-install-recommends ca-certificates curl \
	&& rm -rf /var/lib/apt/lists/* \
	&& curl -fsSL "https://github.com/hledgerorg/hledger/releases/download/${HLEDGER_VERSION}/hledger-linux-x64.tar.gz" \
		| tar -xz -C /usr/local/bin hledger \
	&& chmod +x /usr/local/bin/hledger

WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /repo/server/dist ./dist

USER node
EXPOSE 8080
CMD ["node", "dist/index.js"]
