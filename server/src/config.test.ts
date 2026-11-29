import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.js';

describe('loadConfig', () => {
	it('parses a minimal valid environment', () => {
		const config = loadConfig({
			DATABASE_URL: 'postgres://user:pass@localhost:5432/hledger_web',
			APP_VERSION: '1.2.3'
		});
		expect(config.HOST).toBe('127.0.0.1');
		expect(config.PORT).toBe(8080);
		expect(config.APP_VERSION).toBe('1.2.3');
		expect(config.NODE_ENV).toBe('development');
	});

	it('rejects a missing database URL', () => {
		expect(() => loadConfig({})).toThrow(ConfigError);
	});

	it('coerces the port', () => {
		const config = loadConfig({
			DATABASE_URL: 'postgres://localhost/hledger_web',
			PORT: '9123'
		});
		expect(config.PORT).toBe(9123);
	});
});
