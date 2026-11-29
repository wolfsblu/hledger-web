import { describe, expect, it } from 'vitest';
import type { Transaction } from '@hledger-web/contracts';
import {
	amountTone,
	compareDecimalMagnitude,
	decimalShare,
	formatMoney,
	formatSignedMoney,
	primaryAmount,
	sumAmounts,
	sumByCommodity
} from './money.js';

describe('money formatting', () => {
	it('keeps exact decimal strings and never rounds', () => {
		expect(formatMoney('1234.5678', '$')).toBe('$1234.5678');
		expect(formatMoney('-0.10', 'EUR')).toBe('-0.10 EUR');
		expect(formatMoney('0.30000000000000004', '')).toBe('0.30000000000000004');
	});

	it('groups thousands only when asked for display', () => {
		expect(formatMoney('1234567.8912', '$', { group: true })).toBe('$1,234,567.8912');
		expect(formatSignedMoney('-2500.00', '$', { group: true })).toBe('-$2,500.00');
		expect(formatMoney('1234567.8912', '$')).toBe('$1234567.8912');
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

describe('exact sums', () => {
	it('adds decimals with BigInt and keeps the widest scale', () => {
		expect(sumAmounts(['0.10', '0.20'])).toBe('0.30');
		expect(sumAmounts(['1.5', '2.25'])).toBe('3.75');
		expect(sumAmounts(['2500.00', '-2500.00'])).toBe('0.00');
		expect(sumAmounts(['-12.50', '-7.50'])).toBe('-20.00');
		expect(sumAmounts(['nope'])).toBeNull();
	});

	it('separates debits and credits per commodity', () => {
		expect(
			sumByCommodity([
				{ amount: '18.50', commodity: '$' },
				{ amount: '-18.50', commodity: '$' },
				{ amount: '2.00', commodity: 'EUR' }
			])
		).toEqual([
			{ commodity: '$', debit: '18.50', credit: '18.50' },
			{ commodity: 'EUR', debit: '2.00', credit: '0' }
		]);
	});

	it('computes a display ratio without floating point money math', () => {
		expect(decimalShare('50.00', '100.00')).toBe(50);
		expect(decimalShare('250.00', '1000.00')).toBe(25);
		expect(decimalShare('0', '0')).toBe(0);
	});
});
