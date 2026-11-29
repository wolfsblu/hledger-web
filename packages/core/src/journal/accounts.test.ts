import { describe, expect, it } from 'vitest';
import {
	accountDepth,
	accountParent,
	accountTypeFromCode,
	parseAccountsWithTypes
} from './accounts.js';

describe('accountTypeFromCode', () => {
	it('maps hledger one-letter types', () => {
		expect(accountTypeFromCode('A')).toBe('Asset');
		expect(accountTypeFromCode('L')).toBe('Liability');
		expect(accountTypeFromCode('E')).toBe('Equity');
		expect(accountTypeFromCode('R')).toBe('Revenue');
		expect(accountTypeFromCode('X')).toBe('Expense');
		expect(accountTypeFromCode('C')).toBe('Cash');
	});

	it('also accepts full names and rejects unknown values', () => {
		expect(accountTypeFromCode('Asset')).toBe('Asset');
		expect(accountTypeFromCode('income')).toBe('Revenue');
		expect(accountTypeFromCode('?')).toBeNull();
		expect(accountTypeFromCode('')).toBeNull();
	});
});

describe('parseAccountsWithTypes', () => {
	it('parses hledger accounts --types output', () => {
		const entries = parseAccountsWithTypes(
			[
				'assets:bank:checking       ; type: A',
				'expenses:food              ; type: X',
				'income:salary              ; type: R',
				'liabilities:credit         ; type: L',
				'equity:opening balances    ; type: E',
				'assets:cash                ; type: C'
			].join('\r\n')
		);
		expect(entries).toEqual([
			{ name: 'assets:bank:checking', type: 'Asset' },
			{ name: 'expenses:food', type: 'Expense' },
			{ name: 'income:salary', type: 'Revenue' },
			{ name: 'liabilities:credit', type: 'Liability' },
			{ name: 'equity:opening balances', type: 'Equity' },
			{ name: 'assets:cash', type: 'Cash' }
		]);
	});

	it('keeps untyped accounts', () => {
		expect(parseAccountsWithTypes('expenses:misc\n')).toEqual([
			{ name: 'expenses:misc', type: null }
		]);
	});
});

describe('account paths', () => {
	it('computes parent and depth', () => {
		expect(accountParent('assets:bank:checking')).toBe('assets:bank');
		expect(accountParent('assets')).toBeNull();
		expect(accountDepth('assets')).toBe(1);
		expect(accountDepth('assets:bank:checking')).toBe(3);
	});
});
