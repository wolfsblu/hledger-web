import { describe, expect, it } from 'vitest';
import type { Transaction } from '@hledger-web/contracts';
import {
	amountTone,
	compareDecimalMagnitude,
	formatMoney,
	formatSignedMoney,
	primaryAmount
} from './money.js';

describe('money formatting', () => {
	it('keeps exact decimal strings and never rounds', () => {
		expect(formatMoney('1234.5678', '$')).toBe('$1234.5678');
		expect(formatMoney('-0.10', 'EUR')).toBe('-0.10 EUR');
		expect(formatMoney('0.30000000000000004', '')).toBe('0.30000000000000004');
	});

	it('places symbol commodities before and codes after the number', () => {
		expect(formatMoney('-12.50', '$')).toBe('-$12.50');
		expect(formatMoney('12.50', 'CHF')).toBe('12.50 CHF');
		expect(formatSignedMoney('12.50', '$')).toBe('+$12.50');
		expect(formatSignedMoney('-12.50', '$')).toBe('-$12.50');
	});

	it('classifies the sign without Number()', () => {
		expect(amountTone('-0.01')).toBe('negative');
		expect(amountTone('0.00')).toBe('zero');
		expect(amountTone('1')).toBe('positive');
	});

	it('compares decimal magnitudes exactly', () => {
		expect(compareDecimalMagnitude('0.10', '0.2')).toBe(-1);
		expect(compareDecimalMagnitude('10.00', '9.999')).toBe(1);
		expect(compareDecimalMagnitude('1.0', '1.00')).toBe(0);
	});
});

describe('primaryAmount', () => {
	it('picks the largest absolute posting and keeps its exact value', () => {
		const transaction = {
			id: 'txn-1',
			date: '2026-11-29',
			date2: null,
			status: 'cleared',
			code: null,
			description: 'Coffee',
			comment: null,
			payee: 'Cafe',
			tags: [],
			previousId: null,
			importBatchId: null,
			source: null,
			postings: [
				{
					index: 0,
					account: 'expenses:food',
					amount: '12.34',
					commodity: '$',
					direction: 'debit',
					status: 'unmarked',
					comment: null,
					tags: []
				},
				{
					index: 1,
					account: 'assets:checking',
					amount: '-12.34',
					commodity: '$',
					direction: 'credit',
					status: 'unmarked',
					comment: null,
					tags: []
				}
			]
		} as Transaction;

		expect(primaryAmount(transaction)).toEqual({ amount: '12.34', commodity: '$' });
	});
});
