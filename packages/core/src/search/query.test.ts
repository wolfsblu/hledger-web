import { describe, expect, it } from 'vitest';
import { freeTextQuery, isSearchQueryEmpty, parseSearchQuery, type SearchQuery } from './query.js';

function parse(input: string): SearchQuery {
	const result = parseSearchQuery(input);
	if (!result.ok) throw new Error(result.error);
	return result.query;
}

describe('parseSearchQuery', () => {
	it('treats empty and whitespace-only input as an empty query', () => {
		for (const input of ['', '   ', '\t\n']) {
			const result = parseSearchQuery(input);
			expect(result.ok).toBe(true);
			if (result.ok) expect(isSearchQueryEmpty(result.query)).toBe(true);
		}
	});

	it('parses free text, quoted phrases, and negation', () => {
		const query = parse('coffee "blue bottle" -refund');
		expect(query.text).toEqual([
			{ value: 'coffee', phrase: false, negated: false },
			{ value: 'blue bottle', phrase: true, negated: false },
			{ value: 'refund', phrase: false, negated: true }
		]);
		expect(freeTextQuery(query)).toBe('coffee "blue bottle"');
	});

	it('parses account subtrees, including quoted values', () => {
		const query = parse(
			'account:expenses:food account:"assets:bank:checking" -account:expenses:tax'
		);
		expect(query.accounts).toEqual([
			{ value: 'expenses:food', negated: false },
			{ value: 'assets:bank:checking', negated: false },
			{ value: 'expenses:tax', negated: true }
		]);
	});

	it('parses amount comparisons with exact decimal strings', () => {
		const query = parse('amount:>=10.25 amount:<0 amount:>-5.5 -amount:<=1000');
		expect(query.amounts).toEqual([
			{ operator: '>=', value: '10.25', negated: false },
			{ operator: '<', value: '0', negated: false },
			{ operator: '>', value: '-5.5', negated: false },
			{ operator: '<=', value: '1000', negated: true }
		]);
	});

	it('parses ISO dates, months, years, and inclusive ranges', () => {
		const query = parse(
			'date:2026 date:2026-02 date:2026-02-28 date:2026-01-01..2026-03-31 date:..2026-06-30 date:2027-01-01..'
		);
		expect(query.dates).toEqual([
			{ from: '2026-01-01', to: '2026-12-31', negated: false },
			{ from: '2026-02-01', to: '2026-02-28', negated: false },
			{ from: '2026-02-28', to: '2026-02-28', negated: false },
			{ from: '2026-01-01', to: '2026-03-31', negated: false },
			{ from: null, to: '2026-06-30', negated: false },
			{ from: '2027-01-01', to: null, negated: false }
		]);
	});

	it('handles leap years and rejects impossible dates', () => {
		expect(parse('date:2024-02').dates[0]).toEqual({
			from: '2024-02-01',
			to: '2024-02-29',
			negated: false
		});
		for (const input of ['date:2026-02-30', 'date:2026-13', 'date:2026-1-1', 'date:not-a-date']) {
			expect(parseSearchQuery(input).ok).toBe(false);
		}
	});

	it('parses status and tag terms', () => {
		const query = parse(
			'status:cleared -status:pending tag:reviewed tag:project="home renovation"'
		);
		expect(query.statuses).toEqual([
			{ value: 'cleared', negated: false },
			{ value: 'pending', negated: true }
		]);
		expect(query.tags).toEqual([
			{ name: 'reviewed', value: null, negated: false },
			{ name: 'project', value: 'home renovation', negated: false }
		]);
	});

	it('keeps apostrophes, percent signs, underscores, and Unicode as literal text', () => {
		const query = parse(`O'Brien 100% foo_bar Café 北京 "O'Brien's"`);
		expect(query.text.map((term) => term.value)).toEqual([
			"O'Brien",
			'100%',
			'foo_bar',
			'Café',
			'北京',
			"O'Brien's"
		]);
	});

	it('keeps unrecognised field-like tokens as free text', () => {
		const query = parse('https://example.com/a:b note:something coffee:');
		expect(query.text.map((term) => term.value)).toEqual([
			'https://example.com/a:b',
			'note:something',
			'coffee:'
		]);
	});

	it('treats likely injection strings as data, not syntax', () => {
		for (const input of [
			`'; drop table transactions; --`,
			`" OR 1=1 --`,
			`account:"x' OR 1=1 --"`,
			`tag:x='; delete from saved_views; --`,
			`x'; delete from postings; --`
		]) {
			const result = parseSearchQuery(input);
			expect(result.ok).toBe(true);
		}
	});

	it('supports escaped quotes inside quoted strings', () => {
		const query = parse('"say \\"hi\\""');
		expect(query.text).toEqual([{ value: 'say "hi"', phrase: true, negated: false }]);
	});

	it('treats an unmatched quote as literal text', () => {
		const query = parse('"unterminated');
		expect(query.text).toEqual([{ value: '"unterminated', phrase: false, negated: false }]);
	});

	it('rejects malformed known fields', () => {
		for (const input of ['account:', 'amount:abc', 'amount:==10', 'status:done', 'tag:']) {
			const result = parseSearchQuery(input);
			expect(result.ok).toBe(false);
		}
	});

	it('treats a lone hyphen as text', () => {
		expect(parse('-').text).toEqual([{ value: '-', phrase: false, negated: false }]);
	});
});
