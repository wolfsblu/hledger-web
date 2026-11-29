import { describe, expect, it, vi } from 'vitest';
import type { HledgerAdapter } from './adapter.js';
import { HledgerInfo } from './info.js';

describe('HledgerInfo', () => {
	it('caches a successful version for the TTL', async () => {
		const version = vi.fn(async () => '1.52.4');
		const info = new HledgerInfo({
			adapter: { version } as unknown as HledgerAdapter,
			successTtlMs: 60_000
		});
		expect(await info.version()).toBe('1.52.4');
		expect(await info.version()).toBe('1.52.4');
		expect(version).toHaveBeenCalledTimes(1);
		expect(info.peek()).toBe('1.52.4');
	});

	it('caches a failure briefly without spawning hledger every time', async () => {
		const version = vi.fn(async () => {
			throw new Error('missing');
		});
		const info = new HledgerInfo({
			adapter: { version } as unknown as HledgerAdapter,
			failureTtlMs: 60_000
		});
		await expect(info.version()).rejects.toThrow('missing');
		await expect(info.version()).rejects.toThrow('missing');
		expect(version).toHaveBeenCalledTimes(1);
		expect(info.peek()).toBeNull();
	});
});
