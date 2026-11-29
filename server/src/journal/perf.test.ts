import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JournalRepository } from '../db/repository.js';
import { HledgerAdapter } from '../hledger/adapter.js';
import { HledgerInfo } from '../hledger/info.js';
import { JournalEvents } from '../services/events.js';
import { JournalService } from './service.js';
import { SyncLog } from './sync-log.js';
import { createTestPool, hasDatabase, resetDatabase } from '../test/db.js';

const hasHledger = spawnSync('hledger', ['--version'], { windowsHide: true }).status === 0;
const describeDb = hasDatabase && hasHledger ? describe : describe.skip;

describeDb('journal sync performance', () => {
	let pool: Pool;
	let dir: string;
	let service: JournalService;

	beforeAll(async () => {
		pool = createTestPool();
		await resetDatabase(pool);
		dir = await mkdtemp(join(tmpdir(), 'hledger-web-perf-'));
	});

	afterAll(async () => {
		await service?.stop();
		await pool?.end();
		await rm(dir, { recursive: true, force: true });
	});

	it('indexes a 10k transaction journal within the platform budget', async () => {
		const journalFile = join(dir, 'ten-thousand.ledger');
		await writeFile(journalFile, makeJournal(10_000), 'utf8');

		const adapter = new HledgerAdapter({ bin: 'hledger', journalFile });
		const repository = new JournalRepository(pool, journalFile);
		service = new JournalService({
			journalFile,
			watchDir: dir,
			pool,
			hledger: adapter,
			hledgerInfo: new HledgerInfo({ adapter }),
			repository,
			events: new JournalEvents(),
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

		const started = performance.now();
		await adapter.printCsv();
		const warmupMs = performance.now() - started;
		console.log(`[perf] warm-up hledger parse: ${Math.round(warmupMs)} ms`);

		const syncStarted = performance.now();
		const result = await service.syncNow('perf', { force: true });
		const elapsed = performance.now() - syncStarted;
		const budget = process.platform === 'win32' ? 4_000 : 3_000;

		console.log(
			`[perf] 10k transaction sync: ${Math.round(elapsed)} ms (budget ${budget} ms, ${process.platform})`
		);

		expect(result.ok).toBe(true);
		expect(result.counts).toMatchObject({
			transactions: 10_000,
			postings: 20_000,
			files: 1
		});
		expect(elapsed).toBeLessThan(budget);
	});
});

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
		const date = new Date(start + Math.floor((index * 86_400_000) / 5)).toISOString().slice(0, 10);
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
