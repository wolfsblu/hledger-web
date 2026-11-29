import { describe, expect, it } from 'vitest';
import type { HealthResponse } from '@hledger-web/contracts';
import { buildApp } from './app.js';
import type { AppConfig } from './config.js';
import type { HealthService } from './services/health.js';

const config: AppConfig = {
	NODE_ENV: 'test',
	HOST: '127.0.0.1',
	PORT: 8080,
	DATABASE_URL: 'postgres://localhost/hledger_web',
	HLEDGER_BIN: 'hledger',
	HLEDGER_FILE: '/tmp/ledger.journal',
	HLEDGER_TIMEOUT_MS: 20_000,
	JOURNAL_SYNC_DEBOUNCE_MS: 250,
	JOURNAL_ENRICH: false,
	JOURNAL_NOTIFY: false,
	HLEDGER_WEB_DATA_DIR: './data',
	PUBLIC_BASE_URL: 'http://localhost:5173',
	LOG_LEVEL: 'silent',
	APP_VERSION: '0.0.0-test'
};

const healthy: HealthResponse = {
	status: 'ok',
	service: 'hledger-web-api',
	version: '0.0.0-test',
	timestamp: '2026-01-01T00:00:00.000Z',
	components: {
		database: { status: 'ok', latencyMs: 2 },
		hledger: { status: 'ok', detail: '1.52.4', latencyMs: 10 },
		journal: { status: 'ok', detail: '1234 bytes' }
	}
};

function fakeHealth(result: HealthResponse): HealthService {
	return { check: async () => result } as unknown as HealthService;
}

describe('GET /health', () => {
	it('returns 200 when healthy', async () => {
		const app = await buildApp({ config, health: fakeHealth(healthy) });
		const response = await app.inject({ method: 'GET', url: '/health' });
		expect(response.statusCode).toBe(200);
		expect(response.json()).toMatchObject({ status: 'ok', service: 'hledger-web-api' });
		await app.close();
	});

	it('exposes an API-prefixed health route for the proxy', async () => {
		const app = await buildApp({ config, health: fakeHealth(healthy) });
		const response = await app.inject({ method: 'GET', url: '/api/v1/health' });
		expect(response.statusCode).toBe(200);
		expect(response.json()).toMatchObject({ status: 'ok' });
		await app.close();
	});

	it('returns 503 when a critical component errors', async () => {
		const app = await buildApp({
			config,
			health: fakeHealth({
				...healthy,
				status: 'error',
				components: {
					...healthy.components,
					database: { status: 'error', detail: 'connection refused' }
				}
			})
		});
		const response = await app.inject({ method: 'GET', url: '/health' });
		expect(response.statusCode).toBe(503);
		expect(response.json().components.database.status).toBe('error');
		await app.close();
	});
});

describe('GET /api/v1/version', () => {
	it('returns the app version', async () => {
		const app = await buildApp({ config, health: fakeHealth(healthy) });
		const response = await app.inject({ method: 'GET', url: '/api/v1/version' });
		expect(response.statusCode).toBe(200);
		expect(response.json()).toMatchObject({ name: 'hledger-web-api', version: '0.0.0-test' });
		await app.close();
	});
});
