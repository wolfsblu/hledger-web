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
account equity:opening       ; type:Equity
account expenses:food        ; type:Expense
account expenses:shopping    ; type:Expense
account expenses:travel      ; type:Expense
account income:salary        ; type:Revenue

2026-01-01 * Opening Balance
    assets:bank:checking       $1000.00
    equity:opening

2026-01-05 * STARBUCKS #1234
    expenses:food              $5.25  ; note:latte
    assets:cash

2026-01-10 * Blue Bottle Coffee  ; reviewed:yes
    expenses:food              $4.50
    assets:cash

2026-01-15 ! Amazon Marketplace  ; project:renovation
    expenses:shopping          $99.99
    assets:bank:checking

2026-01-20 * UBER TRIP  ; flagged:
    expenses:travel            $18.40
    assets:bank:checking

2026-01-25 * Café Zürich
    expenses:food              $12.00
    assets:cash

2026-02-01 * Salary
    income:salary              $-500.00
    assets:bank:checking        $500.00

2026-02-03 * O'Brien's Pub
    expenses:food              $33.10
    assets:cash

2026-02-05 * 100% Juice Bar
    expenses:food              $7.75
    assets:cash
`;

describeDb('search, facets, and saved views', () => {
	let pool: Pool;
	let dir: string;
	let journalFile: string;
	let service: JournalService;
	let repository: JournalRepository;
	let app: FastifyInstance;
	let savedViewId: string;

	beforeAll(async () => {
		pool = createTestPool();
		await resetDatabase(pool);
		await pool.query('truncate table saved_views restart identity cascade');
		dir = await mkdtemp(join(tmpdir(), 'hledger-web-search-'));
		journalFile = join(dir, 'main.ledger');
		await writeFile(journalFile, JOURNAL, 'utf8');

		repository = new JournalRepository(pool, journalFile);
		const events = new JournalEvents();
		const adapter = new HledgerAdapter({ bin: 'hledger', journalFile });
		const hledgerInfo = new HledgerInfo({ adapter });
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
		await pool?.query('truncate table saved_views restart identity cascade').catch(() => undefined);
		await pool?.end();
		await rm(dir, { recursive: true, force: true });
	});

	it('parses structured query terms and combines them with dedicated filters', async () => {
		expect((await search(app, 'account:expenses:food')).total).toBe(5);
		expect((await search(app, 'account:expenses -account:expenses:food')).total).toBe(2);
		expect((await search(app, 'date:2026-01')).total).toBe(6);
		expect((await search(app, 'date:2026-01-01..2026-01-10')).total).toBe(3);
		expect((await search(app, 'status:pending')).total).toBe(1);
		expect((await search(app, 'amount:<-100')).total).toBe(2);
		expect((await search(app, 'amount:>=90')).total).toBe(3);
		expect((await search(app, 'tag:note=latte')).items[0].description).toBe('STARBUCKS #1234');
		expect((await search(app, 'tag:reviewed=yes')).total).toBe(1);
		expect((await search(app, 'tag:project=renovation')).total).toBe(1);
		expect((await search(app, 'tag:flagged')).total).toBe(1);

		// Dedicated params are ANDed with structured q terms, never replaced.
		const narrowed = await searchParams(
			app,
			`q=${encodeURIComponent('account:expenses')}&account=expenses:food`
		);
		expect(narrowed.total).toBe(5);
		const dated = await searchParams(app, 'q=date:2026-02&from=2026-01-01&to=2026-02-28');
		expect(dated.items.map((item: { description: string }) => item.description)).toEqual([
			'100% Juice Bar',
			"O'Brien's Pub",
			'Salary'
		]);
	});

	it('supports quoted phrases, negation, Unicode, and apostrophes', async () => {
		const phrase = await search(app, '"Blue Bottle"');
		expect(phrase.items).toHaveLength(1);
		expect(phrase.items[0].description).toBe('Blue Bottle Coffee');

		const negated = await search(app, '-coffee');
		expect(negated.total).toBe(8);

		expect((await search(app, 'café')).items[0].description).toBe('Café Zürich');
		expect((await search(app, 'zurich')).items[0].description).toBe('Café Zürich');
		expect((await search(app, "O'Brien")).items[0].description).toBe("O'Brien's Pub");
	});

	it('ranks free-text results and returns safe highlight segments', async () => {
		const page = await search(app, 'coffee');
		expect(page.total).toBe(1);
		expect(page.sort).toBe('relevance');
		const item = page.items[0];
		expect(item.relevance).toBeGreaterThan(0);
		expect(item.highlight).toMatchObject({ field: 'description' });
		expect(item.highlight.segments.some((segment: { match: boolean }) => segment.match)).toBe(true);
		expect(item.highlight.text).not.toContain('\u0001');
		expect(item.highlight.text).not.toContain('\u0002');

		const explicitDate = await searchParams(app, 'q=coffee&sort=date_desc');
		expect(explicitDate.sort).toBe('date_desc');
		expect(explicitDate.items[0].highlight).not.toBeNull();
	});

	it('finds typo-tolerant merchant candidates without flooding unrelated rows', async () => {
		const typo = await search(app, 'starbuks');
		expect(typo.total).toBe(1);
		expect(typo.items[0].description).toBe('STARBUCKS #1234');

		const typoPage = await searchParams(app, 'q=starbuks&limit=50');
		expect(
			typoPage.items.every((item: { description: string }) => /STARBUCKS/i.test(item.description))
		).toBe(true);
	});

	it('paginates relevance results with a stable cursor', async () => {
		const ids = new Set<string>();
		let cursor: string | null = null;
		let pages = 0;
		do {
			const query = `q=expenses&limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
			const page = await searchParams(app, query);
			expect(page.sort).toBe('relevance');
			if (pages === 0) expect(page.total).toBe(7);
			for (const item of page.items as Array<{ id: string }>) {
				expect(ids.has(item.id)).toBe(false);
				ids.add(item.id);
			}
			cursor = page.nextCursor;
			pages += 1;
		} while (cursor);
		expect(ids.size).toBe(7);
	});

	it('returns the newest transactions for an empty query', async () => {
		const page = await searchParams(app, 'limit=2');
		expect(page.sort).toBe('date_desc');
		expect(page.items.map((item: { description: string }) => item.description)).toEqual([
			'100% Juice Bar',
			"O'Brien's Pub"
		]);
	});

	it('treats quotes, wildcards, Unicode, and injection strings as data', async () => {
		for (const query of [
			`'; drop table transactions; --`,
			`" OR 1=1 --`,
			`%`,
			`_`,
			`100%`,
			`account:"x' OR 1=1 --"`,
			`tag:x='; delete from saved_views; --`
		]) {
			const response = await app.inject({
				method: 'GET',
				url: `/api/v1/transactions?q=${encodeURIComponent(query)}`
			});
			expect(response.statusCode, query).toBe(200);
		}

		const percent = await search(app, '100%');
		expect(percent.total).toBe(1);
		expect(percent.items[0].description).toBe('100% Juice Bar');
		expect(
			(await search(app, '%')).items.map((item: { description: string }) => item.description)
		).toEqual(['100% Juice Bar']);
		expect((await search(app, '_')).total).toBe(0);
		expect((await search(app, `'; drop table transactions; --`)).total).toBe(0);
		// LIKE metacharacters in account filters are escaped, not treated as wildcards.
		expect((await searchParams(app, 'account=expenses%')).total).toBe(0);
		expect((await searchParams(app, 'account=expenses_')).total).toBe(0);
	});

	it('rejects malformed search expressions', async () => {
		for (const query of ['amount:abc', 'status:done', 'date:2026-02-30']) {
			const response = await app.inject({
				method: 'GET',
				url: `/api/v1/transactions?q=${encodeURIComponent(query)}`
			});
			expect(response.statusCode, query).toBe(400);
			expect(response.json()).toMatchObject({ error: 'invalid_query' });
		}
	});

	it('returns facets that match the filtered result set', async () => {
		const all = await facets(app, '');
		expect(all.total).toBe(9);
		expect(all.dateRange).toEqual({ min: '2026-01-01', max: '2026-02-05' });
		expect(all.accounts).toContainEqual({ value: 'expenses:food', count: 5 });
		expect(all.payees).toContainEqual({ value: 'STARBUCKS #1234', count: 1 });
		expect(all.tags).toContainEqual({ name: 'note', value: 'latte', count: 1 });
		expect(all.tags).toContainEqual({ name: 'flagged', value: '', count: 1 });
		expect(all.statuses).toContainEqual({ value: 'pending', count: 1 });
		expect(all.commodities).toEqual([{ value: '$', count: 9 }]);
		expect(sum(all.statuses)).toBe(all.total);
		expect(sum(all.payees)).toBe(all.total);

		const food = await facets(app, 'account=expenses:food');
		expect(food.total).toBe(5);
		expect(food.dateRange).toEqual({ min: '2026-01-05', max: '2026-02-05' });
		expect(sum(food.statuses)).toBe(5);
		expect(sum(food.payees)).toBe(5);
		expect(
			food.accounts.every(
				(account: { value: string }) =>
					account.value.startsWith('expenses:food') || account.value === 'assets:cash'
			)
		).toBe(true);

		const focused = await facets(app, 'q=coffee');
		expect(focused.total).toBe(1);
		expect(focused.payees).toEqual([{ value: 'Blue Bottle Coffee', count: 1 }]);
		expect(focused.tags).toContainEqual({ name: 'reviewed', value: 'yes', count: 1 });
		expect(focused.dateRange).toEqual({ min: '2026-01-10', max: '2026-01-10' });

		const pending = await facets(app, 'status=pending');
		expect(pending.total).toBe(1);
		expect(pending.statuses).toEqual([{ value: 'pending', count: 1 }]);
	});

	it('round-trips saved views and keeps them across a journal resync', async () => {
		const created = await app.inject({
			method: 'POST',
			url: '/api/v1/saved-views',
			payload: {
				name: 'Coffee expenses',
				query: { q: 'coffee account:expenses', account: 'expenses:food', sort: 'relevance' }
			}
		});
		expect(created.statusCode).toBe(201);
		const view = created.json();
		expect(view).toMatchObject({
			name: 'Coffee expenses',
			sort: 'relevance',
			query: { q: 'coffee account:expenses', account: 'expenses:food', sort: 'relevance' }
		});
		expect(view.id).toMatch(/^[0-9a-f-]{36}$/);
		savedViewId = view.id;

		const list = await app.inject({ method: 'GET', url: '/api/v1/saved-views' });
		expect(list.statusCode).toBe(200);
		expect(list.json().items).toHaveLength(1);

		const updated = await app.inject({
			method: 'PATCH',
			url: `/api/v1/saved-views/${savedViewId}`,
			payload: { name: 'Coffee food' }
		});
		expect(updated.statusCode).toBe(200);
		expect(updated.json()).toMatchObject({ name: 'Coffee food', sort: 'relevance' });

		const resynced = await service.syncNow('resync', { force: true });
		expect(resynced.ok).toBe(true);
		const after = await app.inject({ method: 'GET', url: '/api/v1/saved-views' });
		expect(after.json().items).toHaveLength(1);
		expect(after.json().items[0]).toMatchObject({
			id: savedViewId,
			name: 'Coffee food',
			query: { q: 'coffee account:expenses', account: 'expenses:food', sort: 'relevance' }
		});
	});

	it('validates saved view input and supports delete', async () => {
		for (const payload of [
			{ name: '', query: {} },
			{ name: 'x'.repeat(121), query: {} },
			{ name: 'bad query', query: { q: 'amount:abc' } },
			{ name: 'bad date', query: { from: 'not-a-date' } }
		]) {
			const response = await app.inject({
				method: 'POST',
				url: '/api/v1/saved-views',
				payload
			});
			expect(response.statusCode).toBe(400);
		}

		const emptyPatch = await app.inject({
			method: 'PATCH',
			url: `/api/v1/saved-views/${savedViewId}`,
			payload: {}
		});
		expect(emptyPatch.statusCode).toBe(400);

		const badId = await app.inject({
			method: 'GET',
			url: '/api/v1/saved-views/not-a-uuid'
		});
		expect(badId.statusCode).toBe(400);

		const missing = await app.inject({
			method: 'PATCH',
			url: '/api/v1/saved-views/00000000-0000-4000-8000-000000000000',
			payload: { name: 'missing' }
		});
		expect(missing.statusCode).toBe(404);

		const deleted = await app.inject({
			method: 'DELETE',
			url: `/api/v1/saved-views/${savedViewId}`
		});
		expect(deleted.statusCode).toBe(204);
		const list = await app.inject({ method: 'GET', url: '/api/v1/saved-views' });
		expect(list.json().items).toHaveLength(0);

		const deletedAgain = await app.inject({
			method: 'DELETE',
			url: `/api/v1/saved-views/${savedViewId}`
		});
		expect(deletedAgain.statusCode).toBe(404);
	});
});

async function search(app: FastifyInstance, q: string) {
	return searchParams(app, `q=${encodeURIComponent(q)}`);
}

async function searchParams(app: FastifyInstance, query: string) {
	const response = await app.inject({ method: 'GET', url: `/api/v1/transactions?${query}` });
	expect(response.statusCode, query).toBe(200);
	return response.json();
}

async function facets(app: FastifyInstance, query: string) {
	const response = await app.inject({
		method: 'GET',
		url: `/api/v1/search/facets${query ? `?${query}` : ''}`
	});
	expect(response.statusCode, query).toBe(200);
	return response.json();
}

function sum(items: Array<{ count: number }>): number {
	return items.reduce((total, item) => total + item.count, 0);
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
