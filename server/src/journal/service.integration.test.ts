import { spawnSync } from 'node:child_process';
import { appendFile, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import type { AppConfig } from '../config.js';
import { JournalRepository } from '../db/repository.js';
import { HledgerAdapter } from '../hledger/adapter.js';
import { HledgerInfo } from '../hledger/info.js';
import { JournalEvents } from '../services/events.js';
import type { HealthService } from '../services/health.js';
import { JournalService } from './service.js';
import { SyncLog } from './sync-log.js';
import { createTestPool, hasDatabase, resetDatabase } from '../test/db.js';

const hasHledger = spawnSync('hledger', ['--version'], { windowsHide: true }).status === 0;
const describeDb = hasDatabase && hasHledger ? describe : describe.skip;

const silentLogger = {
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	debug: () => undefined
};

const config: AppConfig = {
	NODE_ENV: 'test',
	HOST: '127.0.0.1',
	PORT: 8080,
	DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://localhost/hledger_web_test',
	HLEDGER_BIN: 'hledger',
	HLEDGER_FILE: '/tmp/ledger.journal',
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
`;

describeDb('JournalService integration', () => {
	let pool: Pool;
	let dir: string;
	let dataDir: string;
	let journalFile: string;
	let service: JournalService | null = null;
	let repository: JournalRepository;
	let adapter: HledgerAdapter;

	beforeEach(async () => {
		pool = createTestPool();
		await resetDatabase(pool);
		dir = await mkdtemp(join(tmpdir(), 'hledger-web-journal-'));
		dataDir = join(dir, 'data');
		journalFile = join(dir, 'main.ledger');
		await writeFile(journalFile, JOURNAL, 'utf8');
		repository = new JournalRepository(pool, journalFile);
		adapter = new HledgerAdapter({ bin: 'hledger', journalFile });
	});

	afterEach(async () => {
		await service?.stop();
		service = null;
		await pool.end();
		await rm(dir, { recursive: true, force: true });
	});

	function makeService(
		options: {
			watch?: boolean;
			enrichment?: boolean;
			hledger?: HledgerAdapter;
		} = {}
	): JournalService {
		const hledger = options.hledger ?? adapter;
		return new JournalService({
			journalFile,
			watchDir: dir,
			pool,
			hledger,
			hledgerInfo: new HledgerInfo({ adapter: hledger }),
			repository,
			events: new JournalEvents(),
			syncLog: new SyncLog(dataDir),
			logger: silentLogger,
			debounceMs: 50,
			enrichment: options.enrichment ?? false,
			watch: options.watch ?? false,
			notifyListener: null
		});
	}

	it('indexes transactions, postings, accounts, and exact amounts', async () => {
		service = makeService();
		const result = await service.syncNow('test', { force: true });

		expect(result.ok).toBe(true);
		expect(result.generation).toBe(1);
		expect(result.counts).toEqual({
			transactions: 3,
			postings: 6,
			accounts: 7,
			files: 1
		});

		const page = await repository.listTransactions({ limit: 50, sort: 'date_desc' }, null);
		expect(page.total).toBe(3);
		expect(page.items.map((item) => item.description)).toEqual([
			'Grocery Store',
			'Salary',
			'Opening Balance'
		]);
		expect(page.items[0]!.postings).toEqual([
			{
				index: 0,
				account: 'expenses:food',
				amount: '25.50',
				commodity: '$',
				direction: 'debit',
				status: 'unmarked',
				comment: null,
				tags: []
			},
			{
				index: 1,
				account: 'assets:cash',
				amount: '-25.50',
				commodity: '$',
				direction: 'credit',
				status: 'unmarked',
				comment: null,
				tags: []
			}
		]);

		const accounts = await repository.listAccounts();
		expect(accounts.find((account) => account.name === 'expenses:food')).toMatchObject({
			type: 'Expense',
			declared: true,
			parent: 'expenses',
			depth: 2
		});
		expect(accounts.find((account) => account.name === 'assets:bank:checking')).toMatchObject({
			type: 'Asset',
			declared: true
		});

		const state = await repository.getState(journalFile);
		expect(Number(state?.generation)).toBe(1);
		expect(state?.hash).toMatch(/^[0-9a-f]{64}$/);
		expect(state?.lastError).toBeNull();

		const log = await readFile(join(dataDir, 'journal-sync.log'), 'utf8');
		expect(log.trim().split('\n')).toHaveLength(1);
		expect(JSON.parse(log.trim())).toMatchObject({ reason: 'test', generation: 1 });
	});

	it('reflects external edits within two seconds', async () => {
		service = makeService({ watch: true });
		await service.start();
		await waitForState(pool, journalFile, (state) => Number(state.generation) === 1);

		const editAt = Date.now();
		await appendFile(
			journalFile,
			'\n2026-01-12 Coffee\n    expenses:food              $4.25\n    assets:cash\n',
			'utf8'
		);

		await waitForState(pool, journalFile, (state) => Number(state.generation) === 2, 5_000);
		const elapsed = Date.now() - editAt;
		expect(elapsed).toBeLessThan(2_000);

		const page = await repository.listTransactions({ limit: 50, sort: 'date_desc' }, null);
		expect(page.items[0]!.description).toBe('Coffee');
		expect(page.items[0]!.postings[0]!.amount).toBe('4.25');
	});

	it('watches included files, not just the main journal', async () => {
		const included = join(dir, 'included.journal');
		await writeFile(
			included,
			'2026-02-01 Included\n    expenses:food              $2.00\n    assets:cash\n',
			'utf8'
		);
		await writeFile(journalFile, 'include included.journal\n', 'utf8');

		service = makeService({ watch: true });
		await service.start();
		await waitForState(pool, journalFile, (state) => Number(state.generation) === 1);

		await writeFile(
			included,
			'2026-02-01 Included\n    expenses:food              $3.00\n    assets:cash\n',
			'utf8'
		);
		await waitForState(pool, journalFile, (state) => Number(state.generation) === 2, 5_000);
		const page = await repository.listTransactions({ limit: 50, sort: 'date_desc' }, null);
		expect(page.items[0]!.postings[0]!.amount).toBe('3.00');
	});

	it('keeps the last good index and records file/line on a parse error', async () => {
		service = makeService({ watch: true });
		await service.start();
		await waitForState(pool, journalFile, (state) => Number(state.generation) === 1);

		await writeFile(
			journalFile,
			'2026-01-01 Broken\n    expenses:food   $10.00\n    assets:cash     $5.00\n',
			'utf8'
		);

		const failed = await waitForState(
			pool,
			journalFile,
			(state) => state.last_error !== null,
			8_000
		);
		expect(failed.generation).toBe('1');
		expect(failed.transaction_count).toBe(3);
		expect(failed.last_error_file).toContain('main.ledger');
		expect(failed.last_error_line).toBe(1);

		const page = await repository.listTransactions({ limit: 50, sort: 'date_desc' }, null);
		expect(page.total).toBe(3);

		await writeFile(journalFile, JOURNAL, 'utf8');
		const recovered = await waitForState(
			pool,
			journalFile,
			(state) => Number(state.generation) === 2 && state.last_error === null,
			8_000
		);
		expect(recovered.transaction_count).toBe(3);
	});

	it('links an edited transaction through previous_id', async () => {
		service = makeService();
		await service.syncNow('test', { force: true });
		const before = await repository.listTransactions({ limit: 50, sort: 'date_desc' }, null);
		const old = before.items.find((item) => item.description === 'Grocery Store');
		expect(old).toBeDefined();

		await writeFile(journalFile, JOURNAL.replace('$25.50', '$30.00'), 'utf8');
		const result = await service.syncNow('edit', { force: true });
		expect(result.ok).toBe(true);

		const after = await repository.listTransactions({ limit: 50, sort: 'date_desc' }, null);
		const edited = after.items.find((item) => item.description === 'Grocery Store');
		expect(edited).toBeDefined();
		expect(edited!.id).not.toBe(old!.id);
		expect(edited!.postings[0]!.amount).toBe('30.00');
		expect(edited!.previousId).toBe(old!.id);
	});

	it('does not trust mtime; an unchanged mtime bump is skipped', async () => {
		service = makeService({ watch: true });
		await service.start();
		await waitForState(pool, journalFile, (state) => Number(state.generation) === 1);

		const now = new Date();
		await utimes(journalFile, now, now);
		await new Promise((resolve) => setTimeout(resolve, 1_000));

		const state = await repository.getState(journalFile);
		expect(Number(state?.generation)).toBe(1);
	});

	it('refuses to replace a good index with an empty one', async () => {
		service = makeService({ watch: true });
		await service.start();
		await waitForState(pool, journalFile, (state) => Number(state.generation) === 1);

		await writeFile(journalFile, '; an empty journal\n', 'utf8');
		const failed = await waitForState(
			pool,
			journalFile,
			(state) => state.last_error !== null,
			8_000
		);
		expect(failed.generation).toBe('1');
		expect(failed.transaction_count).toBe(3);
		const page = await repository.listTransactions({ limit: 50, sort: 'date_desc' }, null);
		expect(page.total).toBe(3);
	});

	it('rebuilds the derived index tables without app-state tables', async () => {
		service = makeService();
		await service.syncNow('test', { force: true });
		await pool.query('truncate table postings, transactions, accounts restart identity');

		const result = await service.syncNow('rebuild', { force: true });
		expect(result.ok).toBe(true);
		expect(result.generation).toBe(2);
		const page = await repository.listTransactions({ limit: 50, sort: 'date_desc' }, null);
		expect(page.total).toBe(3);
	});

	it('coalesces a sync while another process holds the advisory lock', async () => {
		service = makeService();
		const holder = await pool.connect();
		try {
			await holder.query('select pg_try_advisory_lock(hashtext($1))', ['hledger-web:journal-sync']);
			const result = await service.syncNow('test', { force: true });
			expect(result.ok).toBe(true);
			expect(result.skipped).toBe('locked');
			expect(result.generation).toBeNull();
		} finally {
			await holder.query('select pg_advisory_unlock(hashtext($1))', ['hledger-web:journal-sync']);
			holder.release();
		}

		const result = await service.syncNow('test', { force: true });
		expect(result.ok).toBe(true);
		expect(result.generation).toBe(1);
	});

	it('serialises two concurrent sync services and coalesces the loser', async () => {
		const slowAdapter = new SlowAdapter(adapter) as unknown as HledgerAdapter;
		const first = makeService({ hledger: slowAdapter });
		const second = makeService({ hledger: slowAdapter });
		try {
			const results = await Promise.all([
				first.syncNow('a', { force: true }),
				second.syncNow('b', { force: true })
			]);
			expect(results.filter((result) => result.skipped === 'locked')).toHaveLength(1);
			expect(results.filter((result) => result.generation === 1)).toHaveLength(1);
			expect(Number((await repository.getState(journalFile))?.generation)).toBe(1);
		} finally {
			await first.stop();
			await second.stop();
		}
	});

	it('does not call hledger on transaction reads', async () => {
		service = makeService();
		await service.syncNow('test', { force: true });
		const spy = vi.spyOn(adapter, 'run');
		const app = await buildApp({
			config,
			health: fakeHealth(),
			repository,
			journal: service
		});
		try {
			const response = await app.inject({ method: 'GET', url: '/api/v1/transactions' });
			expect(response.statusCode).toBe(200);
			expect(response.json().total).toBe(3);
			expect(spy).not.toHaveBeenCalled();
		} finally {
			await app.close();
		}
	});

	it('enriches tags and source ranges from JSON in the background', async () => {
		await writeFile(
			journalFile,
			`${JOURNAL}\n2026-01-13 * Coffee ; reviewed:yes\n    expenses:food              $4.00 ; posttag:espresso\n    assets:cash\n`,
			'utf8'
		);
		service = makeService({ enrichment: true });
		await service.syncNow('test', { force: true });

		await waitForState(
			pool,
			journalFile,
			(state) => state.generation === '1' && state.enriched_at !== null,
			10_000
		);
		const page = await repository.listTransactions({ limit: 50, sort: 'date_desc' }, null);
		const coffee = page.items.find((item) => item.description === 'Coffee');
		expect(coffee).toBeDefined();
		expect(coffee!.tags).toEqual([{ name: 'reviewed', value: 'yes' }]);
		expect(coffee!.source).not.toBeNull();
		expect(coffee!.source!.file).toContain('main.ledger');
		expect(coffee!.source!.end).toBeGreaterThan(coffee!.source!.start);

		const tagged = await repository.listTransactions(
			{ limit: 50, sort: 'date_desc', q: 'reviewed' },
			null
		);
		expect(tagged.total).toBe(1);

		const postingTagged = await repository.listTransactions(
			{ limit: 50, sort: 'date_desc', q: 'espresso' },
			null
		);
		expect(postingTagged.total).toBe(1);
		expect(postingTagged.items[0]!.description).toBe('Coffee');
	});
});

class SlowAdapter {
	readonly #inner: HledgerAdapter;
	constructor(inner: HledgerAdapter) {
		this.#inner = inner;
	}
	version(): Promise<string> {
		return this.#inner.version();
	}
	check(): Promise<void> {
		return this.#inner.check();
	}
	files(): Promise<string[]> {
		return this.#inner.files();
	}
	async printCsv(): Promise<string> {
		await new Promise((resolve) => setTimeout(resolve, 1_000));
		return await this.#inner.printCsv();
	}
	accountsWithTypes(): Promise<string> {
		return this.#inner.accountsWithTypes();
	}
	printJson(): Promise<unknown> {
		return this.#inner.printJson();
	}
	run(args: string[]) {
		return this.#inner.run(args);
	}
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

interface StateRow {
	generation: string;
	transaction_count: number;
	last_error: string | null;
	last_error_file: string | null;
	last_error_line: number | null;
	enriched_at: Date | null;
}

async function waitForState(
	pool: Pool,
	path: string,
	predicate: (state: StateRow) => boolean,
	timeoutMs = 5_000
): Promise<StateRow> {
	const started = Date.now();
	let last: StateRow | null = null;
	while (Date.now() - started < timeoutMs) {
		const result = await pool.query<StateRow>(
			`select generation::text, transaction_count, last_error, last_error_file,
			        last_error_line, enriched_at
			 from journal_state where path = $1`,
			[path]
		);
		last = result.rows[0] ?? null;
		if (last && predicate(last)) return last;
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
	throw new Error(`timed out waiting for journal state: ${JSON.stringify(last)}`);
}
