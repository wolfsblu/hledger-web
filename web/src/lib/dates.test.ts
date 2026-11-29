import { describe, expect, it } from 'vitest';
import {
	datePresetRange,
	formatDate,
	formatDateGroup,
	formatDateRange,
	formatTimestamp,
	parseIsoDate
} from './dates.js';

describe('date formatting', () => {
	it('formats journal dates without timezone conversion', () => {
		expect(formatDate('2026-11-29')).toBe('Nov 29, 2026');
		expect(formatDateGroup('2026-11-29')).toBe('Sunday, November 29, 2026');
		expect(formatDateRange('2026-11-01', '2026-11-29')).toBe('Nov 1, 2026 – Nov 29, 2026');
		expect(formatDateRange(undefined, undefined)).toBe('All dates');
	});

	it('rejects impossible calendar dates', () => {
		expect(parseIsoDate('2026-02-30')).toBeNull();
		expect(parseIsoDate('not-a-date')).toBeNull();
		expect(parseIsoDate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
	});

	it('renders timestamps in deterministic UTC', () => {
		expect(formatTimestamp('2026-11-29T14:05:00.000Z')).toBe('Nov 29, 2026, 14:05 UTC');
		expect(formatTimestamp(null)).toBe('—');
	});
});

describe('date presets', () => {
	const today = new Date(2026, 11, 29); // 2026-12-29, local

	it('resolves month and year ranges', () => {
		expect(datePresetRange('this-month', today)).toEqual({
			from: '2026-12-01',
			to: '2026-12-29'
		});
		expect(datePresetRange('last-month', today)).toEqual({
			from: '2026-11-01',
			to: '2026-11-30'
		});
		expect(datePresetRange('this-year', today)).toEqual({
			from: '2026-01-01',
			to: '2026-12-29'
		});
		expect(datePresetRange('last-year', today)).toEqual({
			from: '2025-01-01',
			to: '2025-12-31'
		});
	});

	it('resolves rolling ranges inclusively', () => {
		expect(datePresetRange('last7', today)).toEqual({
			from: '2026-12-23',
			to: '2026-12-29'
		});
		expect(datePresetRange('all', today)).toEqual({});
	});
});
