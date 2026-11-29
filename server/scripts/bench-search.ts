import 'dotenv/config';
import { performance } from 'node:perf_hooks';
import { Pool } from 'pg';
import type { TransactionsQuery } from '@hledger-web/contracts';
import { JournalRepository } from '../src/db/repository.js';
import { generateSearchDataset } from '../src/search/dataset.js';

/**
 * Usage:
 *   BENCH_COUNT=20000 BENCH_RUNS=25 pnpm --filter @hledger-web/server bench:search
 *
 * Point DATABASE_URL at a disposable Postgres database: the script replaces the
 * derived read-model tables and leaves app-state tables untouched.
 */
const count = Number(process.env.BENCH_COUNT ?? 20_000);
const runs = Number(process.env.BENCH_RUNS ?? 25);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const pool = new Pool({ connectionString: databaseUrl, max: 4 });
const repository = new JournalRepository(pool, '/benchmark/search');

try {
	await pool.query('truncate table postings, transactions, accounts restart identity');
	const dataset = generateSearchDataset(count);
	const seeded = performance.now();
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
		`Seeded ${count} transactions / ${dataset.postings.length} postings in ${Math.round(
			performance.now() - seeded
		)} ms`
	);

	const queries: Array<{ label: string; query: TransactionsQuery }> = [
		{ label: 'empty (date_desc)', query: { limit: 50 } },
		{ label: 'coffee (relevance)', query: { limit: 50, q: 'coffee' } },
		{ label: 'starbuks (typo/trigram)', query: { limit: 50, q: 'starbuks' } },
		{
			label: 'account + date',
			query: { limit: 50, q: 'account:expenses:food date:2024' }
		},
		{ label: 'tag containment', query: { limit: 50, q: 'tag:reviewed=yes' } },
		{ label: 'amount sort', query: { limit: 50, q: 'amount:>=100', sort: 'amount_desc' } }
	];

	console.log('\n| Query | p50 (ms) | p95 (ms) |');
	console.log('| --- | ---: | ---: |');
	for (const { label, query } of queries) {
		const samples = await measure(async () => {
			await repository.listTransactions(query, null);
		});
		console.log(`| ${label} | ${samples.p50.toFixed(1)} | ${samples.p95.toFixed(1)} |`);
	}

	const allFacets = await measure(async () => {
		await repository.getFacets({ limit: 50 });
	});
	const filteredFacets = await measure(async () => {
		await repository.getFacets({ limit: 50, q: 'coffee' });
	});
	console.log('\n| Facets | p50 (ms) | p95 (ms) |');
	console.log('| --- | ---: | ---: |');
	console.log(
		`| all 20k transactions | ${allFacets.p50.toFixed(1)} | ${allFacets.p95.toFixed(1)} |`
	);
	console.log(
		`| coffee filter | ${filteredFacets.p50.toFixed(1)} | ${filteredFacets.p95.toFixed(1)} |`
	);

	const explain = await pool.query<{ 'QUERY PLAN': string }>(
		`explain (analyze, buffers, format text)
		 select 1 from postings p where p.tags @> '[["reviewed","yes"]]'::jsonb`
	);
	console.log('\n## Tag containment plan\n');
	console.log(explain.rows.map((row) => row['QUERY PLAN']).join('\n'));
} finally {
	await pool.end();
}

async function measure(run: () => Promise<unknown>): Promise<{ p50: number; p95: number }> {
	for (let index = 0; index < 3; index += 1) await run();
	const samples: number[] = [];
	for (let index = 0; index < runs; index += 1) {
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
