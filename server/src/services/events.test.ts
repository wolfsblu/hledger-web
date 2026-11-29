import { describe, expect, it, vi } from 'vitest';
import type { JournalStatus } from '@hledger-web/contracts';
import { JournalEvents } from './events.js';

const status: JournalStatus = {
	journalPath: '/tmp/main.ledger',
	state: 'ok',
	generation: 1,
	hash: 'abc',
	lastSyncAt: null,
	lastSuccessAt: null,
	lastError: null,
	counts: { transactions: 1, postings: 2, accounts: 2, files: 1 },
	sync: {
		running: false,
		queued: false,
		lastDurationMs: null,
		lastReason: null,
		lastSkipped: null
	},
	hledgerVersion: '1.52.4'
};

describe('JournalEvents', () => {
	it('publishes updates once and deduplicates generations', () => {
		const events = new JournalEvents();
		const listener = vi.fn();
		events.subscribe(listener);

		events.publishUpdate(2);
		events.publishUpdate(2);
		events.publishUpdate(1);
		events.publishUpdate(3);

		expect(listener).toHaveBeenCalledTimes(2);
		expect(listener.mock.calls[0]?.[0]).toMatchObject({
			type: 'journal:updated',
			generation: 2
		});
		expect(listener.mock.calls[1]?.[0]).toMatchObject({
			type: 'journal:updated',
			generation: 3
		});
	});

	it('publishes status events and supports unsubscribe', () => {
		const events = new JournalEvents();
		const listener = vi.fn();
		const unsubscribe = events.subscribe(listener);

		events.publishStatus(status);
		expect(listener).toHaveBeenCalledWith({ type: 'journal:status', status });

		unsubscribe();
		events.publishStatus(status);
		expect(listener).toHaveBeenCalledTimes(1);
	});
});
