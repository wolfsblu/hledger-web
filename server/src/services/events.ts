import { Client } from 'pg';
import type { JournalEvent, JournalStatus } from '@hledger-web/contracts';

type Listener = (event: JournalEvent) => void;

export class JournalEvents {
	readonly #listeners = new Set<Listener>();
	#lastGeneration = 0;

	subscribe(listener: Listener): () => void {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	}

	publishUpdate(generation: number): void {
		if (!Number.isSafeInteger(generation) || generation <= this.#lastGeneration) return;
		this.#lastGeneration = generation;
		this.#emit({
			type: 'journal:updated',
			generation,
			at: new Date().toISOString()
		});
	}

	publishStatus(status: JournalStatus): void {
		this.#emit({ type: 'journal:status', status });
	}

	close(): void {
		this.#listeners.clear();
	}

	#emit(event: JournalEvent): void {
		for (const listener of this.#listeners) {
			try {
				listener(event);
			} catch {
				// A broken SSE client must not break the sync path.
			}
		}
	}
}

export interface JournalNotifyListenerOptions {
	connectionString: string;
	events: JournalEvents;
	logger?: {
		error: (obj: unknown, message?: string) => void;
		info: (obj: unknown, message?: string) => void;
	};
	channel?: string;
}

/**
 * Dedicated LISTEN connection. Sync publishes `pg_notify('journal_updated',
 * generation)` after commit; each API instance forwards the notification to its
 * own SSE clients.
 */
export class JournalNotifyListener {
	readonly #connectionString: string;
	readonly #events: JournalEvents;
	readonly #logger: JournalNotifyListenerOptions['logger'];
	readonly #channel: string;
	#client: Client | null = null;
	#stopped = false;
	#retryTimer: ReturnType<typeof setTimeout> | null = null;

	constructor(options: JournalNotifyListenerOptions) {
		this.#connectionString = options.connectionString;
		this.#events = options.events;
		this.#logger = options.logger;
		this.#channel = options.channel ?? 'journal_updated';
	}

	async start(): Promise<void> {
		this.#stopped = false;
		await this.#connect();
	}

	async stop(): Promise<void> {
		this.#stopped = true;
		if (this.#retryTimer) {
			clearTimeout(this.#retryTimer);
			this.#retryTimer = null;
		}
		const client = this.#client;
		this.#client = null;
		if (client) {
			await client.end().catch(() => undefined);
		}
	}

	async #connect(): Promise<void> {
		if (this.#stopped) return;
		const client = new Client({ connectionString: this.#connectionString });
		this.#client = client;

		client.on('error', (error) => {
			this.#logger?.error({ err: error }, 'journal notify listener error');
			void this.#reconnect();
		});
		client.on('end', () => {
			if (!this.#stopped) void this.#reconnect();
		});
		client.on('notification', (notification) => {
			if (notification.channel !== this.#channel) return;
			const generation = Number(notification.payload);
			if (Number.isSafeInteger(generation) && generation > 0) {
				this.#events.publishUpdate(generation);
			}
		});

		try {
			await client.connect();
			await client.query(`listen ${quoteIdentifier(this.#channel)}`);
			this.#logger?.info({ channel: this.#channel }, 'listening for journal updates');
		} catch (error) {
			this.#logger?.error({ err: error }, 'failed to start journal notify listener');
			await this.#reconnect();
		}
	}

	async #reconnect(): Promise<void> {
		if (this.#stopped || this.#retryTimer) return;
		const client = this.#client;
		this.#client = null;
		if (client) await client.end().catch(() => undefined);
		this.#retryTimer = setTimeout(() => {
			this.#retryTimer = null;
			void this.#connect();
		}, 1000);
		this.#retryTimer.unref();
	}
}

function quoteIdentifier(value: string): string {
	return `"${value.replaceAll('"', '""')}"`;
}
