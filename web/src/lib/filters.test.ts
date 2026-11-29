import { describe, expect, it } from 'vitest';
import type { SavedView } from '@hledger-web/contracts';
import {
	buildSavedViewInput,
	buildTransactionsUrl,
	filterChips,
	filtersKey,
	hasActiveFilters,
	parseFilters,
	savedViewToFilters,
	suggestedViewName,
	toApiQuery,
	transactionsQuery
} from './filters.js';

describe('filter parsing', () => {
	it('parses every URL filter and ignores unknown parameters', () => {
		const result = parseFilters(
			new URLSearchParams(
				'from=2026-01-01&to=2026-03-31&account=expenses%3Afood&q=coffee&status=pending&minAmount=10&maxAmount=20.50&commodity=%24&sort=amount_desc&cursor=abc&utm=x'
			)
		);
		expect(result).toEqual({
			ok: true,
			filters: {
				from: '2026-01-01',
				to: '2026-03-31',
				account: 'expenses:food',
				q: 'coffee',
				status: 'pending',
				minAmount: '10',
				maxAmount: '20.50',
				commodity: '$',
				sort: 'amount_desc',
				cursor: 'abc'
			}
		});
	});

	it('omits empty values and keeps an empty URL valid', () => {
		const result = parseFilters(new URLSearchParams('q=&status=&sort='));
		expect(result).toEqual({ ok: true, filters: {} });
	});

	it('rejects invalid filters with an actionable message', () => {
		const result = parseFilters(new URLSearchParams('from=2026-02-30&status=done'));
		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.message).toContain('from');
		}
	});
});

describe('filter URLs', () => {
	it('round-trips and keeps the documented key order', () => {
		const filters = {
			from: '2026-01-01',
			to: '2026-01-31',
			account: 'expenses:food',
			q: 'coffee & tea',
			status: 'cleared' as const,
			minAmount: '1.00',
			maxAmount: '9.99',
			commodity: '$',
			sort: 'date_desc' as const
		};
		const url = buildTransactionsUrl('/transactions', filters);
		const parsed = parseFilters(new URL(url, 'http://localhost').searchParams);
		expect(parsed).toEqual({ ok: true, filters });
		expect(filtersKey(filters)).toBe(transactionsQuery(filters));
		expect(url).toContain('q=coffee+%26+tea');
	});

	it('maps filters to the typed API query and resets pagination explicitly', () => {
		expect(toApiQuery({ q: 'coffee', cursor: 'next', sort: 'relevance' }, 100)).toMatchObject({
			limit: 100,
			q: 'coffee',
			cursor: 'next',
			sort: 'relevance'
		});
	});

	it('creates active chips and clears both ends of a range together', () => {
		const chips = filterChips({
			from: '2026-01-01',
			to: '2026-01-31',
			account: 'expenses:food',
			status: 'pending',
			minAmount: '10',
			maxAmount: '20',
			commodity: '$'
		});
		expect(chips.map((chip) => chip.id)).toEqual([
			'date',
			'account',
			'status',
			'amount',
			'commodity'
		]);
		expect(chips.find((chip) => chip.id === 'date')?.patch).toEqual({
			from: undefined,
			to: undefined
		});
		expect(hasActiveFilters({ sort: 'date_asc' })).toBe(false);
	});

	it('suggests a useful saved-view name', () => {
		expect(suggestedViewName({})).toBe('All transactions');
		expect(
			suggestedViewName({
				q: 'coffee',
				account: 'expenses:food',
				from: '2026-01-01',
				to: '2026-01-31',
				status: 'pending'
			})
		).toBe('“coffee” · food · 2026-01-01 → 2026-01-31 · pending');
	});
});

describe('saved views', () => {
	const view: SavedView = {
		id: '00000000-0000-4000-8000-000000000001',
		name: 'Coffee',
		query: { limit: 50, q: 'coffee', account: 'expenses:food' },
		sort: 'relevance',
		createdAt: '2026-11-29T10:00:00.000Z',
		updatedAt: '2026-11-29T10:00:00.000Z'
	};

	it('converts a saved view back into URL filters without limit/cursor', () => {
		expect(savedViewToFilters(view)).toEqual({
			q: 'coffee',
			account: 'expenses:food',
			sort: 'relevance'
		});
		expect(buildTransactionsUrl('/transactions', savedViewToFilters(view))).toBe(
			'/transactions?account=expenses%3Afood&q=coffee&sort=relevance'
		);
	});

	it('builds a validated create payload from current filters', () => {
		const input = buildSavedViewInput('Coffee', {
			q: 'coffee',
			status: 'cleared',
			cursor: 'ignored',
			sort: 'date_desc'
		});
		expect(input.name).toBe('Coffee');
		expect(input.query.cursor).toBeUndefined();
		expect(input.query.limit).toBe(50);
		expect(input.sort).toBe('date_desc');
	});
});
