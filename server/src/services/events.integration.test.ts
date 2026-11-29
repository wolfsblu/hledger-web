import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { JournalEvent } from '@hledger-web/contracts';
import { JournalEvents, JournalNotifyListener } from './events.js';
import { createTestPool, hasDatabase } from '../test/db.js';

const describeDb = hasDatabase ? describe : describe.skip;

describeDb('JournalNotifyListener', () => {
	let pool: Pool;
	let events: JournalEvents;
	let listener: JournalNotifyListener;

	beforeAll(async () => {
		pool = createTestPool();
		events = new JournalEvents();
		listener = new JournalNotifyListener({
			connectionString: process.env.DATABASE_URL!,
			events,
			logger: { info: () => undefined, error: () => undefined }
		});
		await listener.start();
	});

	afterAll(async () => {
		await listener?.stop();
		await pool?.end();
	});

	it('forwards a Postgres NOTIFY as a journal update', async () => {
		const received: JournalEvent[] = [];
		const unsubscribe = events.subscribe((event) => received.push(event));
		try {
			await pool.query(`select pg_notify('journal_updated', $1)`, ['4242']);
			const deadline = Date.now() + 5_000;
			while (Date.now() < deadline && received.length === 0) {
				await new Promise((resolve) => setTimeout(resolve, 25));
			}
			expect(received).toContainEqual(
				expect.objectContaining({ type: 'journal:updated', generation: 4242 })
			);
		} finally {
			unsubscribe();
		}
	});
});
