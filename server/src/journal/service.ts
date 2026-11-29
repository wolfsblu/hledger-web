import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import chokidar, { type FSWatcher } from 'chokidar';
import type { Pool, PoolClient } from 'pg';
import type {
	JournalHealth,
	JournalStatus,
	JournalSyncState
} from '@hledger-web/contracts';
import {
	parseAccountsWithTypes,
	type AccountTypeEntry
} from '@hledger-web/core';
import type { HledgerAdapter } from '../hledger/adapter.js';
import { describeJournalError } from '../hledger/errors.js';
import type { HledgerInfo } from '../hledger/info.js';
import type { JournalRepository } from '../db/repository.js';
import type { JournalFileState } from '../db/schema.js';
import { parsePrintCsv } from './csv.js';
import { buildReadModel, parseDeclaredAccounts } from './index-model.js';
import { applyPreviousIds, indexTransactions } from './ids.js';
import { buildEnrichment } from './enrichment.js';
import type { SyncLog } from './sync-log.js';
import type { JournalEvents, JournalNotifyListener } from '../services/events.js';

const SYNC_LOCK_KEY = 'hledger-web:journal-sync';
const FORBIDDEN_WATCH_ROOTS = ['/mnt/documents'];

export interface JournalLogger {
	info: (obj: unknown, message?: string) => void;
	warn: (obj: unknown, message?: string) => void;
	error: (obj: unknown, message?: string) => void;
	debug: (obj: unknown, message?: string) => void;
}

export interface JournalServiceOptions {
	journalFile: string;
	watchDir?: string | undefined;
	pool: Pool;
	hledger: HledgerAdapter;
	hledgerInfo: HledgerInfo;
	repository: JournalRepository;
	events: JournalEvents;
	syncLog: SyncLog;
	logger: JournalLogger;
	debounceMs?: number;
	enrichment?: boolean;
	watch?: boolean;
	notifyListener?: JournalNotifyListener | null;
}

export interface SyncResult {
	ok: boolean;
	skipped: 'locked' | 'unchanged' | null;
	generation: number | null;
	durationMs: number;
	error: string | null;
	counts: {
		transactions: number;
		postings: number;
		accounts: number;
		files: number;
	} | null;
}

interface FileHash {
	path: string;
	hash: string;
	size: number;
	mtime: Date;
	text: string;
}

interface FileSet {
	files: FileHash[];
	combinedHash: string;
	declaredAccounts: Set<string>;
}

export class JournalService {
	readonly #journalFile: string;
	readonly #watchDir: string;
	readonly #pool: Pool;
	readonly #hledger: HledgerAdapter;
	readonly #hledgerInfo: HledgerInfo;
	readonly #repository: JournalRepository;
	readonly #events: JournalEvents;
	readonly #syncLog: SyncLog;
	readonly #logger: JournalLogger;
	readonly #debounceMs: number;
	readonly #enrichmentEnabled: boolean;
	readonly #watchEnabled: boolean;
	readonly #notifyListener: JournalNotifyListener | null;

	#files: JournalFileState[] = [];
	#watcher: FSWatcher | null = null;
	#watchedFiles = new Set<string>();
	#timer: ReturnType<typeof setTimeout> | null = null;
	#pending: { reason: string; force: boolean } | null = null;
	#running: Promise<SyncResult> | null = null;
	#startPromise: Promise<void> | null = null;
	#stopped = false;
	#lastReason: string | null = null;
	#lastSkipped: 'locked' | 'unchanged' | null = null;
	#enriching = false;
	#enrichPending = false;

	constructor(options: JournalServiceOptions) {
		this.#journalFile = resolve(options.journalFile);
		this.#watchDir = resolve(options.watchDir ?? dirname(this.#journalFile));
		this.#pool = options.pool;
		this.#hledger = options.hledger;
		this.#hledgerInfo = options.hledgerInfo;
		this.#repository = options.repository;
		this.#events = options.events;
		this.#syncLog = options.syncLog;
		this.#logger = options.logger;
		this.#debounceMs = options.debounceMs ?? 250;
		this.#enrichmentEnabled = options.enrichment ?? true;
		this.#watchEnabled = options.watch ?? true;
		this.#notifyListener = options.notifyListener ?? null;
	}

	get journalFile(): string {
		return this.#journalFile;
	}

	/** Start watching and perform the initial sync. Safe to call once. */
	start(): Promise<void> {
		if (!this.#startPromise) {
			this.#startPromise = this.#start();
		}
		return this.#startPromise;
	}

	async stop(): Promise<void> {
		this.#stopped = true;
		if (this.#timer) {
			clearTimeout(this.#timer);
			this.#timer = null;
		}
		this.#pending = null;
		if (this.#running) await this.#running.catch(() => undefined);
		await this.#watcher?.close();
		this.#watcher = null;
		await this.#notifyListener?.stop();
	}

	/**
	 * Fire-and-forget trigger used by the HTTP endpoint and the watcher. A
	 * request during a running sync is coalesced into one follow-up run.
	 */
	requestSync(reason: string, options: { force?: boolean } = {}): {
		accepted: boolean;
		coalesced: boolean;
	} {
		this.#lastReason = reason;
		if (this.#running) {
			this.#setPending(reason, options.force ?? false);
			return { accepted: false, coalesced: true };
		}
		void this.#startRun(reason, options.force ?? false).catch((error) => {
			this.#logger.error({ err: error, reason }, 'journal sync failed unexpectedly');
		});
		return { accepted: true, coalesced: false };
	}

	/** Await a sync. Used by tests and the startup path. */
	async syncNow(
		reason = 'manual',
		options: { force?: boolean } = {}
	): Promise<SyncResult> {
		this.#lastReason = reason;
		if (this.#running) {
			this.#setPending(reason, options.force ?? true);
			return await this.#running;
		}
		return await this.#startRun(reason, options.force ?? true);
	}

	async status(): Promise<JournalStatus> {
		const state = await this.#repository.getState(this.#journalFile);
		const running = this.#running !== null;
		const lastError = state?.lastError
			? {
					message: state.lastError,
					file: state.lastErrorFile,
					line: state.lastErrorLine,
					column: state.lastErrorColumn,
					at: state.lastErrorAt?.toISOString() ?? new Date().toISOString()
				}
			: null;

		const syncState: JournalSyncState = running
			? 'syncing'
			: lastError
				? 'error'
				: Number(state?.generation ?? 0) > 0
					? 'ok'
					: 'idle';

		return {
			journalPath: this.#journalFile,
			state: syncState,
			generation: Number(state?.generation ?? 0),
			hash: state?.hash ?? null,
			lastSyncAt: state?.lastAttemptAt?.toISOString() ?? null,
			lastSuccessAt: state?.lastSuccessAt?.toISOString() ?? null,
			lastError,
			counts: {
				transactions: state?.transactionCount ?? 0,
				postings: state?.postingCount ?? 0,
				accounts: state?.accountCount ?? 0,
				files: state?.fileCount ?? 0
			},
			sync: {
				running,
				queued: this.#pending !== null,
				lastDurationMs: state?.durationMs ?? null,
				lastReason: this.#lastReason,
				lastSkipped: this.#lastSkipped
			},
			hledgerVersion: this.#hledgerInfo.peek()
		};
	}

	async healthState(): Promise<JournalHealth> {
		const state = await this.#repository.getState(this.#journalFile);
		return {
			generation: Number(state?.generation ?? 0),
			lastSyncAt: state?.lastAttemptAt?.toISOString() ?? null,
			lastSuccessAt: state?.lastSuccessAt?.toISOString() ?? null,
			transactionCount: state?.transactionCount ?? 0,
			lastError: state?.lastError ?? null
		};
	}

	async #start(): Promise<void> {
		this.#stopped = false;
		try {
			const state = await this.#repository.getState(this.#journalFile);
			this.#files = state?.files ?? [];
		} catch (error) {
			this.#logger.error({ err: error }, 'could not load journal state');
		}

		void this.#hledgerInfo.version().catch(() => undefined);

		if (this.#watchEnabled) {
			await this.#startWatcher();
		}
		if (this.#notifyListener) {
			await this.#notifyListener.start().catch((error) => {
				this.#logger.error({ err: error }, 'journal notification listener failed to start');
			});
		}

		try {
			await this.syncNow('startup', { force: true });
		} catch (error) {
			this.#logger.error({ err: error }, 'initial journal sync failed');
		}
	}

	async #startRun(reason: string, force: boolean): Promise<SyncResult> {
		const run = this.#doSync(reason, force);
		this.#running = run;
		try {
			return await run;
		} finally {
			if (this.#running === run) this.#running = null;
			const pending = this.#pending;
			this.#pending = null;
			if (pending && !this.#stopped) {
				setTimeout(() => {
					void this.#startRun(pending.reason, pending.force).catch((error) => {
						this.#logger.error({ err: error }, 'coalesced journal sync failed');
					});
				}, 0);
			}
		}
	}

	async #doSync(reason: string, force: boolean): Promise<SyncResult> {
		const started = performance.now();
		let client: PoolClient | null = null;
		let acquired = false;

		try {
			client = await this.#pool.connect();
			const lock = await client.query<{ locked: boolean }>(
				'select pg_try_advisory_lock(hashtext($1)) as locked',
				[SYNC_LOCK_KEY]
			);
			if (!lock.rows[0]?.locked) {
				this.#lastSkipped = 'locked';
				const durationMs = Math.round(performance.now() - started);
				await this.#writeLog({
					reason,
					mtime: null,
					hash: null,
					durationMs,
					generation: null,
					skipped: 'locked',
					counts: null,
					error: null
				});
				return {
					ok: true,
					skipped: 'locked',
					generation: null,
					durationMs,
					error: null,
					counts: null
				};
			}
			acquired = true;

			const state = await this.#repository.getState(this.#journalFile);
			const known = await this.#hashKnownFiles();
			if (
				!force &&
				known !== null &&
				state?.hash === known.combinedHash &&
				known.combinedHash !== '' &&
				!state.lastError
			) {
				this.#lastSkipped = 'unchanged';
				const durationMs = Math.round(performance.now() - started);
				await this.#writeLog({
					reason,
					mtime: state?.mtime?.toISOString() ?? null,
					hash: known.combinedHash,
					durationMs,
					generation: Number(state.generation),
					skipped: 'unchanged',
					counts: null,
					error: null
				});
				return {
					ok: true,
					skipped: 'unchanged',
					generation: Number(state.generation),
					durationMs,
					error: null,
					counts: null
				};
			}

			const discovery = await this.#discoverAndRead();
			if (!force && state?.hash === discovery.combinedHash && !state.lastError) {
				this.#lastSkipped = 'unchanged';
				const durationMs = Math.round(performance.now() - started);
				await this.#writeLog({
					reason,
					mtime: maxMtime(discovery.files)?.toISOString() ?? null,
					hash: discovery.combinedHash,
					durationMs,
					generation: Number(state.generation),
					skipped: 'unchanged',
					counts: null,
					error: null
				});
				return {
					ok: true,
					skipped: 'unchanged',
					generation: Number(state.generation),
					durationMs,
					error: null,
					counts: null
				};
			}

			const transactions = parsePrintCsv(discovery.csv);
			if (transactions.length === 0 && (state?.transactionCount ?? 0) > 0) {
				throw new Error(
					'hledger produced an empty index while the previous generation had transactions; keeping the last good index'
				);
			}

			const indexed = indexTransactions(transactions);
			const existing = await this.#repository.getExistingSnapshots();
			applyPreviousIds(indexed, existing);

			const accountTypes: AccountTypeEntry[] = parseAccountsWithTypes(discovery.accounts);
			const model = buildReadModel(indexed, accountTypes, discovery.declaredAccounts);

			const durationMs = Math.round(performance.now() - started);
			const { generation } = await this.#repository.replaceReadModel({
				path: this.#journalFile,
				hash: discovery.combinedHash,
				mtime: maxMtime(discovery.files),
				size: totalSize(discovery.files),
				files: discovery.files.map((file) => ({
					path: file.path,
					hash: file.hash,
					size: file.size
				})),
				transactions: model.transactions,
				postings: model.postings,
				accounts: model.accounts,
				durationMs
			});

			this.#files = discovery.files.map((file) => ({
				path: file.path,
				hash: file.hash,
				size: file.size
			}));
			this.#lastSkipped = null;
			await this.#updateWatcher().catch((error) => {
				this.#logger.error({ err: error }, 'failed to update journal watcher');
			});

			try {
				await client.query('select pg_notify($1, $2)', [
					'journal_updated',
					String(generation)
				]);
			} catch (error) {
				this.#logger.warn({ err: error }, 'failed to publish journal_updated notification');
			}
			this.#events.publishUpdate(generation);

			const counts = {
				transactions: model.transactions.length,
				postings: model.postings.length,
				accounts: model.accounts.length,
				files: discovery.files.length
			};
			await this.#writeLog({
				reason,
				mtime: maxMtime(discovery.files)?.toISOString() ?? null,
				hash: discovery.combinedHash,
				durationMs,
				generation,
				skipped: null,
				counts,
				error: null
			});

			const status = await this.status().catch(() => null);
			if (status) this.#events.publishStatus(status);

			if (this.#enrichmentEnabled) {
				void this.#enrich(generation, discovery.combinedHash);
			}

			return {
				ok: true,
				skipped: null,
				generation,
				durationMs,
				error: null,
				counts
			};
		} catch (error) {
			const details = describeJournalError(error);
			const durationMs = Math.round(performance.now() - started);
			this.#lastSkipped = null;
			this.#logger.error({ err: error, file: details.file, line: details.line }, 'journal sync failed');
			await this.#repository
				.recordSyncError({
					path: this.#journalFile,
					message: details.message,
					file: details.file,
					line: details.line,
					column: details.column,
					durationMs
				})
				.catch((dbError) => {
					this.#logger.error({ err: dbError }, 'failed to record journal sync error');
				});
			await this.#writeLog({
				reason,
				mtime: null,
				hash: null,
				durationMs,
				generation: null,
				skipped: null,
				counts: null,
				error: details.message
			});
			const status = await this.status().catch(() => null);
			if (status) this.#events.publishStatus(status);

			return {
				ok: false,
				skipped: null,
				generation: null,
				durationMs,
				error: details.message,
				counts: null
			};
		} finally {
			if (client) {
				if (acquired) {
					await client
						.query('select pg_advisory_unlock(hashtext($1))', [SYNC_LOCK_KEY])
						.catch(() => undefined);
				}
				client.release();
			}
		}
	}

	/**
	 * Read the files from the previous sync for the cheap unchanged check. If a
	 * known file is missing, return null and let hledger rediscover the include
	 * list (the file may have been removed from the journal).
	 */
	async #hashKnownFiles(): Promise<{ combinedHash: string } | null> {
		if (this.#files.length === 0) return null;
		try {
			const hashes = await Promise.all(
				this.#files.map(async (file) => ({
					path: resolve(file.path),
					hash: await hashFile(file.path)
				}))
			);
			return { combinedHash: combineHashes(hashes) };
		} catch (error) {
			this.#logger.debug({ err: error }, 'known journal file missing; rediscovering');
			return null;
		}
	}

	async #discoverAndRead(): Promise<FileSet & { csv: string; accounts: string }> {
		const [filesResult, csvResult, accountsResult] = await Promise.allSettled([
			this.#hledger.files(),
			this.#hledger.printCsv(),
			this.#hledger.accountsWithTypes()
		]);
		if (filesResult.status === 'rejected') throw filesResult.reason;
		if (csvResult.status === 'rejected') throw csvResult.reason;
		if (accountsResult.status === 'rejected') throw accountsResult.reason;

		const discovered =
			filesResult.value.length > 0 ? filesResult.value : [this.#journalFile];
		const paths = uniquePaths([this.#journalFile, ...discovered]);
		for (const path of paths) assertAllowedPath(path);

		const files = await Promise.all(
			paths.map(async (path) => {
				const resolved = resolve(path);
				const [buffer, info] = await Promise.all([readFile(resolved), stat(resolved)]);
				return {
					path: resolved,
					hash: createHash('sha256').update(buffer).digest('hex'),
					size: info.size,
					mtime: info.mtime,
					text: stripBom(buffer.toString('utf8'))
				};
			})
		);

		const declaredAccounts = new Set<string>();
		for (const file of files) {
			for (const name of parseDeclaredAccounts(file.text)) declaredAccounts.add(name);
		}

		return {
			files,
			combinedHash: combineHashes(files.map((file) => ({ path: file.path, hash: file.hash }))),
			declaredAccounts,
			csv: csvResult.value,
			accounts: accountsResult.value
		};
	}

	async #startWatcher(): Promise<void> {
		assertAllowedPath(this.#watchDir);
		const ignored = (candidate: string) => isIgnoredPath(candidate);
		this.#watcher = chokidar.watch([this.#watchDir], {
			ignoreInitial: true,
			awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 50 },
			ignored
		});
		this.#watcher.on('all', (event) => {
			if (event === 'add' || event === 'change' || event === 'unlink') {
				this.#schedule('watch');
			}
		});
		this.#watcher.on('error', (error) => {
			this.#logger.error({ err: error }, 'journal watcher error');
		});
		this.#watchedFiles = new Set();
		await this.#updateWatcher();
	}

	async #updateWatcher(): Promise<void> {
		if (!this.#watcher) return;
		const desired = new Set(this.#files.map((file) => resolve(file.path)));
		for (const file of desired) {
			if (!this.#watchedFiles.has(file)) {
				this.#watcher.add(file);
				this.#watchedFiles.add(file);
			}
		}
		for (const file of [...this.#watchedFiles]) {
			if (!desired.has(file) && file !== this.#watchDir) {
				await this.#watcher.unwatch(file);
				this.#watchedFiles.delete(file);
			}
		}
	}

	#schedule(reason: string): void {
		if (this.#stopped) return;
		if (this.#timer) clearTimeout(this.#timer);
		this.#timer = setTimeout(() => {
			this.#timer = null;
			this.requestSync(reason);
		}, this.#debounceMs);
	}

	#setPending(reason: string, force: boolean): void {
		if (this.#pending) {
			this.#pending.reason = reason;
			this.#pending.force = this.#pending.force || force;
		} else {
			this.#pending = { reason, force };
		}
	}

	async #enrich(generation: number, hash: string): Promise<void> {
		if (this.#enriching) {
			this.#enrichPending = true;
			return;
		}
		this.#enriching = true;
		try {
			const json = await this.#hledger.printJson();
			const enrichment = buildEnrichment(json);
			const applied = await this.#repository.applyEnrichment({
				path: this.#journalFile,
				generation,
				hash,
				transactions: enrichment.transactions,
				postings: enrichment.postings
			});
			if (applied) {
				const status = await this.status().catch(() => null);
				if (status) this.#events.publishStatus(status);
			}
		} catch (error) {
			this.#logger.warn({ err: error }, 'journal JSON enrichment failed');
		} finally {
			this.#enriching = false;
			if (this.#enrichPending) {
				this.#enrichPending = false;
				const state = await this.#repository.getState(this.#journalFile).catch(() => null);
				if (state) void this.#enrich(Number(state.generation), state.hash ?? '');
			}
		}
	}

	async #writeLog(input: {
		reason: string;
		mtime: string | null;
		hash: string | null;
		durationMs: number;
		generation: number | null;
		skipped: 'locked' | 'unchanged' | null;
		counts: {
			transactions: number;
			postings: number;
			accounts: number;
			files: number;
		} | null;
		error: string | null;
	}): Promise<void> {
		await this.#syncLog.append({
			at: new Date().toISOString(),
			reason: input.reason,
			file: this.#journalFile,
			mtime: input.mtime,
			hash: input.hash,
			durationMs: input.durationMs,
			generation: input.generation,
			skipped: input.skipped,
			counts: input.counts,
			error: input.error
		});
	}
}

function uniquePaths(paths: string[]): string[] {
	const seen = new Set<string>();
	const unique: string[] = [];
	for (const path of paths) {
		const resolved = resolve(path);
		const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
		if (seen.has(key)) continue;
		seen.add(key);
		unique.push(resolved);
	}
	return unique.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function assertAllowedPath(path: string): void {
	const normalized = path.replaceAll('\\', '/').toLowerCase();
	for (const root of FORBIDDEN_WATCH_ROOTS) {
		if (normalized === root || normalized.startsWith(`${root}/`)) {
			throw new Error(
				`refusing to watch or index ${path}: the rclone/Synology archive is not a live journal`
			);
		}
	}
}

function isIgnoredPath(path: string): boolean {
	const normalized = path.replaceAll('\\', '/').toLowerCase();
	for (const root of FORBIDDEN_WATCH_ROOTS) {
		if (normalized === root || normalized.startsWith(`${root}/`)) return true;
	}
	if (/(^|\/)(\.git|node_modules|\.svelte-kit|dist)(\/|$)/.test(normalized)) return true;
	if (/\.(swp|tmp|temp)$/.test(normalized)) return true;
	if (/~$/.test(normalized)) return true;
	return false;
}

async function hashFile(path: string): Promise<string> {
	const buffer = await readFile(path);
	return createHash('sha256').update(buffer).digest('hex');
}

function combineHashes(files: Array<{ path: string; hash: string }>): string {
	const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
	const hash = createHash('sha256');
	for (const file of sorted) {
		hash.update(file.path);
		hash.update('\0');
		hash.update(file.hash);
		hash.update('\n');
	}
	return hash.digest('hex');
}

function maxMtime(files: FileHash[]): Date | null {
	let max: Date | null = null;
	for (const file of files) {
		if (!max || file.mtime > max) max = file.mtime;
	}
	return max;
}

function totalSize(files: FileHash[]): number {
	return files.reduce((total, file) => total + file.size, 0);
}

function stripBom(text: string): string {
	return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}
