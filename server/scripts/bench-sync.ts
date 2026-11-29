#!/usr/bin/env tsx
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { createDatabase } from '../src/db/client.js';
import { JournalRepository } from '../src/db/repository.js';
import { HledgerAdapter } from '../src/hledger/adapter.js';
import { HledgerInfo } from '../src/hledger/info.js';
import { JournalService } from '../src/journal/service.js';
import { SyncLog } from '../src/journal/sync-log.js';
import { JournalEvents } from '../src/services/events.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
if (!/test/i.test(url) && process.env.ALLOW_BENCH_DB !== '1') {
	throw new Error(
		'refusing to benchmark against a non-test database (set ALLOW_BENCH_DB=1 to override)'
	);
}

const runs = Number(process.env.BENCH_RUNS ?? 3);
const realJournal = process.env.BENCH_JOURNAL;
const dir = await mkdtemp(join(tmpdir(), 'hledger-web-bench-sync-'));
const { pool } = createDatabase(url);
const repository = new JournalRepository(pool);
const events = new JournalEvents();

try {
	if (realJournal) {
		await benchmark('real', realJournal);
	}

	const synthetic = join(dir, 'synthetic-10000.ledger');
	await writeFile(synthetic, makeJournal(10_000), 'utf8');
	await benchmark('synthetic-10000', synthetic);
} finally {
	await pool.end();
	await rm(dir, { recursive: true, force: true });
}

async function benchmark(label: string, journalFile: string): Promise<void> {
	await pool.query(
		'truncate table postings, transactions, accounts, journal_state restart identity cascade'
	);

	const adapter = new HledgerAdapter({ bin: process.env.HLEDGER_BIN ?? 'hledger', journalFile });
	const hledgerInfo = new HledgerInfo({ adapter });
	const service = new JournalService({
		journalFile,
		watchDir: dirname(journalFile),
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
		enrichment: false,
		watch: false,
		notifyListener: null
	});

	// Warm the OS/hledger caches outside the measured initial sync.
	await adapter.printCsv();

	const coldStarted = performance.now();
	const cold = await service.syncNow('bench-cold', { force: true });
	const coldMs = performance.now() - coldStarted;
	if (!cold.ok) throw new Error(cold.error ?? 'cold sync failed');

	const unchangedStarted = performance.now();
	const unchanged = await service.syncNow('bench-unchanged', { force: false });
	const unchangedMs = performance.now() - unchangedStarted;

	const times: number[] = [];
	let counts = cold.counts;
	for (let index = 0; index < runs; index += 1) {
		const started = performance.now();
		const result = await service.syncNow('bench-warm', { force: true });
		times.push(performance.now() - started);
		if (!result.ok) throw new Error(result.error ?? 'warm sync failed');
		counts = result.counts;
	}
	times.sort((a, b) => a - b);
	const median = times[Math.floor(times.length / 2)] ?? 0;
	const digest = createHash('sha256').update(await readFile(journalFile)).digest('hex');

	console.log(
		JSON.stringify({
			label,
			journal: journalFile,
			sha256: digest,
			coldMs: Math.round(coldMs),
			warmRuns: runs,
			warmTimesMs: times.map((value) => Math.round(value)),
			warmMedianMs: Math.round(median),
			unchangedMs: Math.round(unchangedMs),
			unchangedSkipped: unchanged.skipped,
			counts
		})
	);
	await service.stop();
}

function makeJournal(count: number): string {
	const lines = [
		'account assets:bank:checking  ; type:Asset',
		'account expenses:food        ; type:Expense',
		'account expenses:shopping    ; type:Expense',
		'account expenses:transport   ; type:Expense',
		'account expenses:utilities   ; type:Expense',
		'account expenses:subscriptions ; type:Expense',
		'account income:salary        ; type:Revenue',
		''
	];
	const merchants = [
		'BLUE BOTTLE COFFEE',
		'STARBUCKS #1234',
		'AMAZON MKTPLACE PMTS',
		'WHOLE FOODS MARKET',
		'UBER TRIP',
		'SHELL OIL 5744',
		'NETFLIX.COM',
		'COMCAST CABLE',
		'TRADER JOES #221',
		'TARGET T-1234'
	];
	const categories = [
		'expenses:food',
		'expenses:shopping',
		'expenses:transport',
		'expenses:utilities',
		'expenses:subscriptions'
	];
	const start = Date.UTC(2020, 0, 1);
	for (let index = 0; index < count; index += 1) {
		const date = new Date(start + Math.floor((index * 86_400_000) / 5))
			.toISOString()
			.slice(0, 10);
		const merchant = merchants[index % merchants.length];
		const category = categories[index % categories.length];
		const amount = ((index % 37) + 1) * 3.17;
		lines.push(`${date} * ${merchant} ${index}`);
		lines.push(`    ${category}    $${amount.toFixed(2)}`);
		lines.push('    assets:bank:checking');
		lines.push('');
	}
	return lines.join('\n');
}
