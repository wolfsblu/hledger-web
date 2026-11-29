import { performance } from 'node:perf_hooks';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TransactionsQuery } from '@hledger-web/contracts';
import { JournalRepository } from '../db/repository.js';
import { createTestPool, hasDatabase, resetDatabase } from '../test/db.js';
import { generateSearchDataset } from './dataset.js';

const describeDb = hasDatabase ? describe : describe.skip;
const COUNT = 20_000;
// The Windows development database runs in a Podman VM, so it is treated as a
// LAN-class target. CI uses a local Postgres service and the 50 ms budget.
const SEARCH_P95_BUDGET_MS = Number(
	process.env.SEARCH_P95_BUDGET_MS ?? (process.platform === 'win32' ? 100 : 50)
);
const FACET_P95_BUDGET_MS = Number(process.env.FACET_P95_BUDGET_MS ?? 200);

describeDb('search performance at 20k transactions', () => {
	let pool: Pool;
	let repository: JournalRepository;

	beforeAll(async () => {
		pool = createTestPool();
		await resetDatabase(pool);
		repository = new JournalRepository(pool, '/benchmark/search');
		const dataset = generateSearchDataset(COUNT);
		const started = performance.now();
		await repository.replaceReadModel({
			path: '/benchmark/search',
			hash: 'benchmark-seed',
			mtime: null,
			size: 0,
			files: [],
			transactions: dataset.transactions,
			postings: dataset.postings,
			accounts: [],
			durationMs: 0
		});
		await pool.query('vacuum (analyze) transactions, postings');
		console.log(
			`[perf] seeded ${COUNT} transactions / ${dataset.postings.length} postings in ${Math.round(performance.now() - started)} ms`
		);
	});

	afterAll(async () => {
		await pool?.end();
	});

	it('keeps transaction search p95 inside the local/LAN budget', async () => {
		const queries: TransactionsQuery[] = [
			{ limit: 50, q: 'coffee' },
			{ limit: 50, q: 'starbuks' },
			{ limit: 50, q: 'account:expenses:food date:2024' },
			{ limit: 50, q: 'tag:reviewed=yes' },
			{ limit: 50, q: 'amount:>=100', sort: 'amount_desc' },
			{ limit: 50 }
		];

		for (const query of queries) {
			const samples = await measure(async () => {
				await repository.listTransactions(query, null);
			});
			console.log(
				`[perf] search ${JSON.stringify(query.q ?? '(empty)')} p50=${samples.p50.toFixed(1)} ms p95=${samples.p95.toFixed(1)} ms`
			);
			expect(samples.p95, JSON.stringify(query)).toBeLessThan(SEARCH_P95_BUDGET_MS);
		}
	});

	it('computes facets in one planned query set that matches the result set', async () => {
		const query: TransactionsQuery = { limit: 50, q: 'coffee' };
		const all = await measure(async () => {
			await repository.getFacets(query);
		});
		console.log(`[perf] facets all p50=${all.p50.toFixed(1)} ms p95=${all.p95.toFixed(1)} ms`);
		expect(all.p95).toBeLessThan(FACET_P95_BUDGET_MS);

		const filtered = await measure(async () => {
			await repository.getFacets({ limit: 50, account: 'expenses:food' });
		});
		console.log(
			`[perf] facets filtered p50=${filtered.p50.toFixed(1)} ms p95=${filtered.p95.toFixed(1)} ms`
		);
		expect(filtered.p95).toBeLessThan(FACET_P95_BUDGET_MS);

		const page = await repository.listTransactions(query, null);
		const facets = await repository.getFacets(query);
		expect(facets.total).toBe(page.total);
		expect(facets.statuses.reduce((sum, entry) => sum + entry.count, 0)).toBe(facets.total);
		expect(facets.payees.reduce((sum, entry) => sum + entry.count, 0)).toBe(facets.total);
		expect(facets.dateRange.min).not.toBeNull();
		expect(facets.dateRange.max).not.toBeNull();
	});

	it('uses the posting tags GIN index for tag containment', async () => {
		const explain = await pool.query<{ 'QUERY PLAN': string }>(
			`explain (format text)
			 select 1 from postings p
			 where p.tags @> '[["reviewed","yes"]]'::jsonb`
		);
		const plan = explain.rows.map((row) => row['QUERY PLAN']).join('\n');
		console.log(`[perf] tag plan:\n${plan}`);
		expect(plan).toContain('postings_tags_idx');

		const tagged = await repository.listTransactions({ limit: 50, q: 'tag:reviewed=yes' }, null);
		expect(tagged.total).toBeGreaterThan(0);
	});
});

async function measure(
	run: () => Promise<unknown>,
	iterations = 24
): Promise<{ p50: number; p95: number }> {
	for (let index = 0; index < 3; index += 1) await run();
	const samples: number[] = [];
	for (let index = 0; index < iterations; index += 1) {
		const started = performance.now();
		await run();
		samples.push(performance.now() - started);
	}
	samples.sort((a, b) => a - b);
	return {
		p50: samples[Math.floor(samples.length * 0.5)]!,
		p95: samples[Math.ceil(samples.length * 0.95) - 1]!
	};
}
