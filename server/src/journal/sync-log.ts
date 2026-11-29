import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

export interface SyncLogEntry {
	at: string;
	reason: string;
	file: string;
	mtime: string | null;
	hash: string | null;
	durationMs: number;
	generation: number | null;
	skipped: string | null;
	counts: {
		transactions: number;
		postings: number;
		accounts: number;
		files: number;
	} | null;
	error: string | null;
}

/**
 * Append-only JSONL timeline in the app data dir. This is deliberately a file,
 * not a Postgres table: it is diagnostic history and must survive a read-model
 * rebuild.
 */
export class SyncLog {
	readonly #dataDir: string;
	readonly #path: string;
	#queue: Promise<void> = Promise.resolve();

	constructor(dataDir: string) {
		this.#dataDir = dataDir;
		this.#path = join(dataDir, 'journal-sync.log');
	}

	async append(entry: SyncLogEntry): Promise<void> {
		this.#queue = this.#queue
			.then(async () => {
				await mkdir(this.#dataDir, { recursive: true });
				await appendFile(this.#path, `${JSON.stringify(entry)}\n`, 'utf8');
			})
			.catch(() => undefined);
		await this.#queue;
	}
}
