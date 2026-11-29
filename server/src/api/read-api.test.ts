import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import type { AppConfig } from '../config.js';
import { JournalRepository } from '../db/repository.js';
import { HledgerAdapter } from '../hledger/adapter.js';
import { HledgerInfo } from '../hledger/info.js';
import { JournalService } from '../journal/service.js';
import { SyncLog } from '../journal/sync-log.js';
import { JournalEvents } from '../services/events.js';
import type { HealthService } from '../services/health.js';
import { createTestPool, hasDatabase, resetDatabase } from '../test/db.js';

const hasHledger = spawnSync('hledger', ['--version'], { windowsHide: true }).status === 0;
const describeDb = hasDatabase && hasHledger ? describe : describe.skip;

const config: AppConfig = {
	NODE_ENV: 'test',
	HOST: '127.0.0.1',
	PORT: 0,
	DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://localhost/hledger_web_test',
	HLEDGER_BIN: 'hledger',
	HLEDGER_FILE: '',
	HLEDGER_TIMEOUT_MS: 20_000,
	JOURNAL_SYNC_DEBOUNCE_MS: 50,
	JOURNAL_ENRICH: false,
	JOURNAL_NOTIFY: false,
	HLEDGER_WEB_DATA_DIR: './data',
	PUBLIC_BASE_URL: 'http://localhost:5173',
	LOG_LEVEL: 'silent',
	APP_VERSION: '0.0.0-test'
};

const JOURNAL = `account assets:bank:checking  ; type:Asset
account assets:cash          ; type:Asset
account equity:opening balances ; type:Equity
account expenses:food        ; type:Expense
account expenses:shopping    ; type:Expense
account income:salary        ; type:Revenue
account liabilities:credit   ; type:Liability

2026-01-01 * Opening Balance
    assets:bank:checking       $1000.00
    equity:opening balances

2026-01-05 * Salary
    income:salary              $-500.00
    assets:bank:checking        $500.00

2026-01-10 Grocery Store
    expenses:food              $25.50
    assets:cash

2026-01-15 ! Coffee Shop ; reviewed:yes
    expenses:food              $4.25
    liabilities:credit         $-4.25

2026-02-01 Amazon
    expenses:shopping          $99.99
    assets:bank:checking
`;

describeDb('read API', () => {
	let pool: Pool;
	let dir: string;
	let journalFile: string;
	let service: JournalService;
	let repository: JournalRepository;
	let events: JournalEvents;
	let hledgerInfo: HledgerInfo;
	let app: FastifyInstance;

	beforeAll(async () => {
		pool = createTestPool();
		await resetDatabase(pool);
		dir = await mkdtemp(join(tmpdir(), 'hledger-web-api-'));
		journalFile = join(dir, 'main.ledger');
		await writeFile(journalFile, JOURNAL, 'utf8');

		repository = new JournalRepository(pool, journalFile);
		events = new JournalEvents();
		const adapter = new HledgerAdapter({ bin: 'hledger', journalFile });
		hledgerInfo = new HledgerInfo({ adapter });
		service = new JournalService({
			journalFile,
			watchDir: dir,
			pool,
			hledger: adapter,
			hledgerInfo,
			repository,
			events,
			syncLog: new SyncLog(join(dir, 'data')),
			logger: {
				info: () => undefined,
				warn: () => undefined,
				error: () => undefined,
				debug: () => undefined
			},
			enrichment: true,
			watch: false,
			notifyListener: null
		});
		await service.syncNow('test', { force: true });
		await waitForEnrichment(pool, journalFile);
		await hledgerInfo.version();

		app = await buildApp({
			config,
			health: fakeHealth(),
			journal: service,
			repository,
			events,
			hledgerInfo
		});
	});

	afterAll(async () => {
		await app?.close();
		await service?.stop();
		await pool?.end();
		await rm(dir, { recursive: true, force: true });
	});

	it('returns journal status without spawning hledger', async () => {
		const response = await app.inject({ method: 'GET', url: '/api/v1/journal/status' });
		expect(response.statusCode).toBe(200);
		const body = response.json();
		expect(body).toMatchObject({
			state: 'ok',
			generation: 1,
			counts: { transactions: 5, postings: 10 }
		});
		expect(body.hledgerVersion).toMatch(/^1\./);
	});

	it('reports the active journal generation, not stale journal_state rows', async () => {
		await pool.query(
			"insert into journal_state (path, generation) values ('/tmp/stale-journal', 999)"
		);
		try {
			const body = await getTransactions(app, 'limit=1');
			expect(body.generation).toBe(1);
		} finally {
			await pool.query("delete from journal_state where path = '/tmp/stale-journal'");
		}
	});

	it('paginates with a stable cursor and returns postings', async () => {
		const first = await app.inject({ method: 'GET', url: '/api/v1/transactions?limit=2' });
		expect(first.statusCode).toBe(200);
		const firstBody = first.json();
		expect(firstBody.total).toBe(5);
		expect(firstBody.items).toHaveLength(2);
		expect(firstBody.items.map((item: { date: string }) => item.date)).toEqual([
			'2026-02-01',
			'2026-01-15'
		]);
		expect(firstBody.items[0].postings[0]).toMatchObject({
			account: 'expenses:shopping',
			amount: '99.99',
			commodity: '$'
		});
		expect(firstBody.nextCursor).toBeTruthy();

		const second = await app.inject({
			method: 'GET',
			url: `/api/v1/transactions?limit=2&cursor=${encodeURIComponent(firstBody.nextCursor)}`
		});
		const secondBody = second.json();
		expect(secondBody.items.map((item: { date: string }) => item.date)).toEqual([
			'2026-01-10',
			'2026-01-05'
		]);
		expect(secondBody.nextCursor).toBeTruthy();

		const third = await app.inject({
			method: 'GET',
			url: `/api/v1/transactions?limit=2&cursor=${encodeURIComponent(secondBody.nextCursor)}`
		});
		const thirdBody = third.json();
		expect(thirdBody.items.map((item: { date: string }) => item.date)).toEqual(['2026-01-01']);
		expect(thirdBody.nextCursor).toBeNull();
	});

	it('filters by date, account subtree, text, status, amount, and commodity', async () => {
		const dateRange = await getTransactions(app, 'from=2026-01-01&to=2026-01-31');
		expect(dateRange.total).toBe(4);

		const account = await getTransactions(app, 'account=expenses');
		expect(account.items.map((item: { description: string }) => item.description)).toEqual([
			'Amazon',
			'Coffee Shop',
			'Grocery Store'
		]);

		const text = await getTransactions(app, 'q=coffee');
		expect(text.items).toHaveLength(1);
		expect(text.items[0].description).toBe('Coffee Shop');

		const status = await getTransactions(app, 'status=pending');
		expect(status.items).toHaveLength(1);
		expect(status.items[0].description).toBe('Coffee Shop');

		const amount = await getTransactions(app, 'minAmount=20&maxAmount=30');
		expect(amount.items).toHaveLength(1);
		expect(amount.items[0].description).toBe('Grocery Store');

		const commodity = await getTransactions(app, 'commodity=%24');
		expect(commodity.total).toBe(5);
	});

	it('sorts by amount and description deterministically', async () => {
		const byAmount = await getTransactions(app, 'sort=amount_desc');
		expect(byAmount.items[0].description).toBe('Opening Balance');

		const byDescription = await getTransactions(app, 'sort=description_asc');
		expect(byDescription.items.map((item: { description: string }) => item.description)).toEqual([
			'Amazon',
			'Coffee Shop',
			'Grocery Store',
			'Opening Balance',
			'Salary'
		]);
	});

	it('gets one transaction and 404s for unknown IDs', async () => {
		const page = await getTransactions(app, 'limit=1');
		const id = page.items[0].id as string;
		const response = await app.inject({ method: 'GET', url: `/api/v1/transactions/${id}` });
		expect(response.statusCode).toBe(200);
		expect(response.json()).toMatchObject({ id, description: 'Amazon' });

		const missing = await app.inject({
			method: 'GET',
			url: '/api/v1/transactions/0000000000000000'
		});
		expect(missing.statusCode).toBe(404);
	});

	it('lists accounts and builds a tree with synthetic parents', async () => {
		const flat = await app.inject({ method: 'GET', url: '/api/v1/accounts' });
		expect(flat.statusCode).toBe(200);
		const accounts = flat.json().items as Array<{ name: string; type: string }>;
		expect(accounts.find((account) => account.name === 'expenses:food')?.type).toBe('Expense');
		expect(accounts.find((account) => account.name === 'assets:bank:checking')?.type).toBe('Asset');

		const tree = await app.inject({ method: 'GET', url: '/api/v1/accounts/tree' });
		expect(tree.statusCode).toBe(200);
		const roots = tree.json().items as Array<{
			name: string;
			children: Array<{ name: string; children: unknown[] }>;
		}>;
		const assets = roots.find((root) => root.name === 'assets');
		expect(assets).toBeDefined();
		expect(assets!.children.map((child) => child.name)).toContain('assets:bank');
	});

	it('returns payees, tags, commodities, and the hledger version', async () => {
		const response = await app.inject({ method: 'GET', url: '/api/v1/meta' });
		expect(response.statusCode).toBe(200);
		const body = response.json();
		expect(body.payees).toContain('Amazon');
		expect(body.tags).toContain('reviewed');
		expect(body.commodities).toEqual(['$']);
		expect(body.hledgerVersion).toMatch(/^1\./);
	});

	it('rejects invalid queries and cursors', async () => {
		const badQuery = await app.inject({
			method: 'GET',
			url: '/api/v1/transactions?from=not-a-date'
		});
		expect(badQuery.statusCode).toBe(400);
		const badCursor = await app.inject({
			method: 'GET',
			url: '/api/v1/transactions?cursor=not-a-cursor'
		});
		expect(badCursor.statusCode).toBe(400);
	});

	it('exposes SSE status and journal updates', async () => {
		const sseApp = await buildApp({
			config,
			health: fakeHealth(),
			journal: service,
			repository,
			events,
			hledgerInfo
		});
		const address = await sseApp.listen({ host: '127.0.0.1', port: 0 });
		const controller = new AbortController();
		try {
			const response = await fetch(`${address}/api/v1/events`, {
				signal: controller.signal
			});
			expect(response.status).toBe(200);
			expect(response.headers.get('content-type')).toContain('text/event-stream');
			const reader = response.body!.getReader();
			const decoder = new TextDecoder();
			let received = '';
			received += decoder.decode((await reader.read()).value ?? new Uint8Array(), {
				stream: true
			});
			expect(received).toContain('event: journal:status');

			events.publishUpdate(999);
			const deadline = Date.now() + 3_000;
			while (!received.includes('event: journal:updated') && Date.now() < deadline) {
				const chunk = await reader.read();
				if (chunk.done) break;
				received += decoder.decode(chunk.value, { stream: true });
			}
			expect(received).toContain('event: journal:updated');
			expect(received).toContain('"generation":999');
		} finally {
			controller.abort();
			await sseApp.close();
		}
	});

	it('accepts a manual sync and increments the generation', async () => {
		const response = await app.inject({ method: 'POST', url: '/api/v1/journal/sync' });
		expect(response.statusCode).toBe(202);
		expect(response.json()).toMatchObject({ accepted: true, coalesced: false });
		await waitForGeneration(pool, journalFile, 2);
	});
});

async function getTransactions(app: FastifyInstance, query: string) {
	const response = await app.inject({ method: 'GET', url: `/api/v1/transactions?${query}` });
	expect(response.statusCode).toBe(200);
	return response.json();
}

function fakeHealth(): HealthService {
	return {
		check: async () => ({
			status: 'ok',
			service: 'hledger-web-api',
			version: '0.0.0-test',
			timestamp: new Date().toISOString(),
			components: {
				database: { status: 'ok' },
				hledger: { status: 'ok' },
				journal: { status: 'ok' }
			}
		})
	} as unknown as HealthService;
}

async function waitForEnrichment(pool: Pool, path: string): Promise<void> {
	const deadline = Date.now() + 15_000;
	while (Date.now() < deadline) {
		const result = await pool.query<{ enriched_at: Date | null }>(
			'select enriched_at from journal_state where path = $1',
			[path]
		);
		if (result.rows[0]?.enriched_at) return;
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
	throw new Error('timed out waiting for JSON enrichment');
}

async function waitForGeneration(pool: Pool, path: string, generation: number): Promise<void> {
	const deadline = Date.now() + 10_000;
	while (Date.now() < deadline) {
		const result = await pool.query<{ generation: string }>(
			'select generation::text from journal_state where path = $1',
			[path]
		);
		if (Number(result.rows[0]?.generation) === generation) return;
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
	throw new Error(`timed out waiting for generation ${generation}`);
}
