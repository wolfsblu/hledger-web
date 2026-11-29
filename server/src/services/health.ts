import { stat } from 'node:fs/promises';
import type { Pool } from 'pg';
import type { ComponentHealth, HealthResponse, HealthState } from '@hledger-web/contracts';
import type { HledgerAdapter } from '../hledger/adapter.js';
import { checkDatabase } from '../db/client.js';

export interface HealthServiceOptions {
	pool: Pool;
	hledger: HledgerAdapter;
	journalFile: string | undefined;
	version: string;
}

export class HealthService {
	readonly #pool: Pool;
	readonly #hledger: HledgerAdapter;
	readonly #journalFile: string | undefined;
	readonly #version: string;

	constructor(options: HealthServiceOptions) {
		this.#pool = options.pool;
		this.#hledger = options.hledger;
		this.#journalFile = options.journalFile;
		this.#version = options.version;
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

		return {
			status,
			service: 'hledger-web-api',
			version: this.#version,
			timestamp: new Date().toISOString(),
			components: { database, hledger, journal }
		};
	}

	async #checkDatabase(): Promise<ComponentHealth> {
		try {
			const { latencyMs } = await checkDatabase(this.#pool);
			return { status: 'ok', latencyMs };
		} catch (error) {
			return { status: 'error', detail: errorMessage(error) };
		}
	}

	async #checkHledger(): Promise<ComponentHealth> {
		const started = performance.now();
		try {
			const version = await this.#hledger.version();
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

function isErrno(error: unknown, code: string): boolean {
	return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
