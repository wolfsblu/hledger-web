import { stat } from 'node:fs/promises';
import type { Pool } from 'pg';
import type {
	ComponentHealth,
	HealthResponse,
	HealthState,
	JournalHealth
} from '@hledger-web/contracts';
import type { HledgerInfo } from '../hledger/info.js';
import type { JournalService } from '../journal/service.js';
import { checkDatabase } from '../db/client.js';

export interface HealthServiceOptions {
	pool: Pool;
	hledgerInfo: HledgerInfo;
	journalFile: string | undefined;
	version: string;
	journal?: JournalService | null;
	databaseCacheMs?: number;
}

export class HealthService {
	readonly #pool: Pool;
	readonly #hledgerInfo: HledgerInfo;
	readonly #journalFile: string | undefined;
	readonly #version: string;
	readonly #journal: JournalService | null;
	readonly #databaseCacheMs: number;
	#databaseCache: { result: ComponentHealth; expiresAt: number } | null = null;

	constructor(options: HealthServiceOptions) {
		this.#pool = options.pool;
		this.#hledgerInfo = options.hledgerInfo;
		this.#journalFile = options.journalFile;
		this.#version = options.version;
		this.#journal = options.journal ?? null;
		this.#databaseCacheMs = options.databaseCacheMs ?? 5_000;
	}

	async check(): Promise<HealthResponse> {
		const [database, hledger, journal] = await Promise.all([
			this.#checkDatabase(),
			this.#checkHledger(),
			this.#checkJournal()
		]);

		let status: HealthState = 'ok';
		if (database.status === 'error' || hledger.status === 'error') {
			status = 'error';
		} else if (journal.status !== 'ok') {
			status = 'degraded';
		}

		const response: HealthResponse = {
			status,
			service: 'hledger-web-api',
			version: this.#version,
			timestamp: new Date().toISOString(),
			components: { database, hledger, journal }
		};

		if (this.#journal) {
			const journalState = await this.#journal.healthState().catch(() => null);
			if (journalState) response.journalState = journalState;
		}

		return response;
	}

	async #checkDatabase(): Promise<ComponentHealth> {
		const now = Date.now();
		if (this.#databaseCache && now < this.#databaseCache.expiresAt) {
			return this.#databaseCache.result;
		}
		let result: ComponentHealth;
		try {
			const { latencyMs } = await checkDatabase(this.#pool);
			result = { status: 'ok', latencyMs };
		} catch (error) {
			result = { status: 'error', detail: errorMessage(error) };
		}
		this.#databaseCache = { result, expiresAt: now + this.#databaseCacheMs };
		return result;
	}

	async #checkHledger(): Promise<ComponentHealth> {
		const started = performance.now();
		try {
			const version = await this.#hledgerInfo.version();
			return {
				status: 'ok',
				detail: version,
				latencyMs: Math.round(performance.now() - started)
			};
		} catch (error) {
			return { status: 'error', detail: errorMessage(error) };
		}
	}

	async #checkJournal(): Promise<ComponentHealth> {
		if (!this.#journalFile) {
			return { status: 'degraded', detail: 'HLEDGER_FILE is not configured' };
		}

		if (this.#journal) {
			try {
				const state: JournalHealth = await this.#journal.healthState();
				if (state.lastError) {
					return {
						status: 'degraded',
						detail: `generation ${state.generation}; last sync failed: ${firstLine(state.lastError)}`
					};
				}
				return {
					status: 'ok',
					detail: `generation ${state.generation}; ${state.transactionCount} transactions`
				};
			} catch (error) {
				return { status: 'degraded', detail: errorMessage(error) };
			}
		}

		try {
			const info = await stat(this.#journalFile);
			if (!info.isFile()) {
				return { status: 'error', detail: 'journal path is not a file' };
			}
			return { status: 'ok', detail: `${info.size} bytes` };
		} catch (error) {
			if (isErrno(error, 'ENOENT')) {
				return { status: 'error', detail: 'journal file not found' };
			}
			return { status: 'error', detail: errorMessage(error) };
		}
	}
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function firstLine(value: string): string {
	return value.split(/\r?\n/, 1)[0] ?? value;
}

function isErrno(error: unknown, code: string): boolean {
	return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
