import { describe, expect, it } from 'vitest';
import {
	canonicalFingerprintInput,
	normalizeDescription,
	splitPayeeAndNote
} from './fingerprint.js';
import type { JournalTransaction } from './types.js';

function transaction(overrides: Partial<JournalTransaction> = {}): JournalTransaction {
	return {
		txnIndex: 1,
		date: '2026-01-01',
		date2: null,
		status: '*',
		code: null,
		description: 'Coffee',
		comment: null,
		payee: 'Coffee',
		postings: [
			{ index: 0, account: 'expenses:food', quantity: '5.00', commodity: '$', credit: null, debit: '5.00', status: null, comment: null },
			{ index: 1, account: 'assets:cash', quantity: '-5.00', commodity: '$', credit: '5.00', debit: null, status: null, comment: null }
		],
		tags: [],
		...overrides
	};
}

describe('canonicalFingerprintInput', () => {
	it('is stable regardless of posting order and trailing zero formatting', () => {
		const first = canonicalFingerprintInput(transaction());
		const reordered = transaction({
			postings: [
				{ index: 0, account: 'assets:cash', quantity: '-5', commodity: '$', credit: '5', debit: null, status: null, comment: null },
				{ index: 1, account: 'expenses:food', quantity: '5.0', commodity: '$', credit: null, debit: '5', status: null, comment: null }
			]
		});
		expect(canonicalFingerprintInput(reordered)).toBe(first);
	});

	it('ignores comments and tags', () => {
		const first = canonicalFingerprintInput(transaction());
		const commented = transaction({
			comment: 'a new note',
			postings: transaction().postings.map((posting) => ({
				...posting,
				comment: 'posting note'
			})),
			tags: [['reviewed', 'yes']]
		});
		expect(canonicalFingerprintInput(commented)).toBe(first);
	});

	it('changes when an amount, account, date, status, code, or description changes', () => {
		const first = canonicalFingerprintInput(transaction());
		const changedAmount = transaction({
			postings: [
				{ index: 0, account: 'expenses:food', quantity: '6.00', commodity: '$', credit: null, debit: '6.00', status: null, comment: null },
				{ index: 1, account: 'assets:cash', quantity: '-6.00', commodity: '$', credit: '6.00', debit: null, status: null, comment: null }
			]
		});
		expect(canonicalFingerprintInput(changedAmount)).not.toBe(first);
		expect(canonicalFingerprintInput(transaction({ date: '2026-01-02' }))).not.toBe(first);
		expect(canonicalFingerprintInput(transaction({ status: '!' }))).not.toBe(first);
		expect(canonicalFingerprintInput(transaction({ code: 'X' }))).not.toBe(first);
		expect(canonicalFingerprintInput(transaction({ description: 'Tea' }))).not.toBe(first);
		const changedAccount = transaction({
			postings: [
				{ index: 0, account: 'expenses:drink', quantity: '5.00', commodity: '$', credit: null, debit: '5.00', status: null, comment: null },
				{ index: 1, account: 'assets:cash', quantity: '-5.00', commodity: '$', credit: '5.00', debit: null, status: null, comment: null }
			]
		});
		expect(canonicalFingerprintInput(changedAccount)).not.toBe(first);
	});

	it('distinguishes commodities', () => {
		const dollars = canonicalFingerprintInput(transaction());
		const euros = canonicalFingerprintInput(
			transaction({
				postings: transaction().postings.map((posting) => ({ ...posting, commodity: 'EUR' }))
			})
		);
		expect(euros).not.toBe(dollars);
	});
});

describe('normalizeDescription', () => {
	it('normalises Unicode and whitespace without changing case', () => {
		expect(normalizeDescription('  Café   au\tlait  ')).toBe('Café au lait');
		expect(normalizeDescription('Cafe\u0301')).toBe('Café');
	});
});

describe('splitPayeeAndNote', () => {
	it('splits hledger payee | note descriptions', () => {
		expect(splitPayeeAndNote('Coffee | with a friend')).toEqual({
			payee: 'Coffee',
			note: 'with a friend'
		});
		expect(splitPayeeAndNote('Coffee')).toEqual({ payee: 'Coffee', note: null });
	});
});
