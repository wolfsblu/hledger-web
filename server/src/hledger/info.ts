import type { HledgerAdapter } from './adapter.js';

export interface HledgerInfoOptions {
	adapter: HledgerAdapter;
	successTtlMs?: number;
	failureTtlMs?: number;
}

/**
 * Caches `hledger --version`. Health checks and page loads must not spawn
 * hledger every time; the binary version only changes on container/deploy
 * changes.
 */
export class HledgerInfo {
	readonly #adapter: HledgerAdapter;
	readonly #successTtlMs: number;
	readonly #failureTtlMs: number;
	#value: string | null = null;
	#failure: unknown = null;
	#expiresAt = 0;
	#pending: Promise<string> | null = null;

	constructor(options: HledgerInfoOptions) {
		this.#adapter = options.adapter;
		this.#successTtlMs = options.successTtlMs ?? 30_000;
		this.#failureTtlMs = options.failureTtlMs ?? 5_000;
	}

	/** Last successfully observed version, without spawning hledger. */
	peek(): string | null {
		return this.#value;
	}

	async version(): Promise<string> {
		const now = Date.now();
		if (now < this.#expiresAt) {
			if (this.#failure) throw this.#failure;
			if (this.#value !== null) return this.#value;
		}
		if (this.#pending) return await this.#pending;

		this.#pending = this.#load();
		try {
			return await this.#pending;
		} finally {
			this.#pending = null;
		}
	}

	async #load(): Promise<string> {
		try {
			const version = await this.#adapter.version();
			this.#value = version;
			this.#failure = null;
			this.#expiresAt = Date.now() + this.#successTtlMs;
			return version;
		} catch (error) {
			this.#failure = error;
			this.#expiresAt = Date.now() + this.#failureTtlMs;
			throw error;
		}
	}
}
