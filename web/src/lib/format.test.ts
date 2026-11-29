import { describe, expect, it } from 'vitest';
import { formatBytes } from './format.js';

describe('formatBytes', () => {
	it('formats small values', () => {
		expect(formatBytes(512)).toBe('512 B');
	});

	it('formats kilobytes', () => {
		expect(formatBytes(1536)).toBe('1.5 KB');
	});

	it('formats megabytes', () => {
		expect(formatBytes(10 * 1024 * 1024)).toBe('10 MB');
	});

	it('rejects invalid values', () => {
		expect(formatBytes(-1)).toBe('—');
	});
});
