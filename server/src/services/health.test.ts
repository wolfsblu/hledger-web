import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import type { HledgerInfo } from '../hledger/info.js';
import type { JournalService } from '../journal/service.js';
import { HealthService } from './health.js';

function fakePool(): { pool: Pool; connects: () => number } {
	let connects = 0;
	const pool = {
		connect: async () => {
			connects += 1;
			return {
				query: async () => ({ rows: [] }),
				release: () => undefined
			};
		}
	} as unknown as Pool;
	return { pool, connects: () => connects };
}

function fakeHledgerInfo(version = '1.52.4'): HledgerInfo {
	return {
		version: vi.fn(async () => version),
		peek: () => version
	} as unknown as HledgerInfo;
}

function fakeJournal(state: {
	lastError?: string | null;
	generation?: number;
	transactionCount?: number;
}): JournalService {
	return {
		healthState: async () => ({
			generation: state.generation ?? 1,
			lastSyncAt: '2026-01-01T00:00:00.000Z',
			lastSuccessAt: '2026-01-01T00:00:00.000Z',
			transactionCount: state.transactionCount ?? 3,
			lastError: state.lastError ?? null
		})
	} as unknown as JournalService;
}

describe('HealthService', () => {
	it('caches database readiness briefly', async () => {
		const { pool, connects } = fakePool();
		const health = new HealthService({
			pool,
			hledgerInfo: fakeHledgerInfo(),
			journalFile: '/tmp/main.ledger',
			version: 'test',
			journal: fakeJournal({})
		});
		await health.check();
		await health.check();
		expect(connects()).toBe(1);
	});

	it('includes journal generation, last sync, count, and error', async () => {
		const { pool } = fakePool();
		const health = new HealthService({
			pool,
			hledgerInfo: fakeHledgerInfo(),
			journalFile: '/tmp/main.ledger',
			version: 'test',
			journal: fakeJournal({
				generation: 7,
				transactionCount: 323,
				lastError: 'main.ledger:9: unbalanced'
			})
		});
		const result = await health.check();
		expect(result.status).toBe('degraded');
		expect(result.journalState).toEqual({
			generation: 7,
			lastSyncAt: '2026-01-01T00:00:00.000Z',
			lastSuccessAt: '2026-01-01T00:00:00.000Z',
			transactionCount: 323,
			lastError: 'main.ledger:9: unbalanced'
		});
		expect(result.components.journal.status).toBe('degraded');
		expect(result.components.journal.detail).toContain('generation 7');
	});

	it('reports an error when hledger is unavailable', async () => {
		const { pool } = fakePool();
		const info = {
			version: vi.fn(async () => {
				throw new Error('hledger not found');
			}),
			peek: () => null
		} as unknown as HledgerInfo;
		const health = new HealthService({
			pool,
			hledgerInfo: info,
			journalFile: '/tmp/main.ledger',
			version: 'test',
			journal: fakeJournal({})
		});
		const result = await health.check();
		expect(result.status).toBe('error');
		expect(result.components.hledger).toMatchObject({
			status: 'error',
			detail: 'hledger not found'
		});
	});
});
