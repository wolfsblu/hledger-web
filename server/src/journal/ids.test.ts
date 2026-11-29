import { describe, expect, it } from 'vitest';
import type { JournalTransaction } from '@hledger-web/core';
import {
	applyPreviousIds,
	fingerprintTransaction,
	indexTransactions,
	publicTransactionId
} from './ids.js';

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
			{
				index: 0,
				account: 'expenses:food',
				quantity: '5.00',
				commodity: '$',
				credit: null,
				debit: '5.00',
				status: null,
				comment: null
			},
			{
				index: 1,
				account: 'assets:cash',
				quantity: '-5.00',
				commodity: '$',
				credit: '5.00',
				debit: null,
				status: null,
				comment: null
			}
		],
		tags: [],
		...overrides
	};
}

describe('transaction fingerprints and IDs', () => {
	it('is stable across resyncs', () => {
		const first = indexTransactions([transaction()]);
		const second = indexTransactions([transaction()]);
		expect(second[0]!.id).toBe(first[0]!.id);
		expect(second[0]!.fingerprint).toBe(first[0]!.fingerprint);
	});

	it('gives duplicate transactions distinct IDs', () => {
		const indexed = indexTransactions([transaction({ txnIndex: 1 }), transaction({ txnIndex: 2 })]);
		expect(indexed[0]!.fingerprint).toBe(indexed[1]!.fingerprint);
		expect(indexed[0]!.ordinal).toBe(1);
		expect(indexed[1]!.ordinal).toBe(2);
		expect(indexed[0]!.id).not.toBe(indexed[1]!.id);
	});

	it('changes the ID when content changes', () => {
		const before = indexTransactions([transaction()])[0]!;
		const after = indexTransactions([
			transaction({
				postings: [
					{
						index: 0,
						account: 'expenses:food',
						quantity: '6.00',
						commodity: '$',
						credit: null,
						debit: '6.00',
						status: null,
						comment: null
					},
					{
						index: 1,
						account: 'assets:cash',
						quantity: '-6.00',
						commodity: '$',
						credit: '6.00',
						debit: null,
						status: null,
						comment: null
					}
				]
			})
		])[0]!;
		expect(after.fingerprint).not.toBe(before.fingerprint);
		expect(after.id).not.toBe(before.id);
	});

	it('links an edit through previous_id', () => {
		const before = indexTransactions([transaction()]);
		const after = indexTransactions([
			transaction({
				postings: [
					{
						index: 0,
						account: 'expenses:food',
						quantity: '6.00',
						commodity: '$',
						credit: null,
						debit: '6.00',
						status: null,
						comment: null
					},
					{
						index: 1,
						account: 'assets:cash',
						quantity: '-6.00',
						commodity: '$',
						credit: '6.00',
						debit: null,
						status: null,
						comment: null
					}
				]
			})
		]);
		const linked = applyPreviousIds(
			after,
			before.map((entry) => ({
				id: entry.id,
				fingerprint: entry.fingerprint,
				date: entry.date,
				description: entry.description,
				previousId: null,
				importBatchId: '00000000-0000-0000-0000-000000000001'
			}))
		);
		expect(linked[0]!.previousId).toBe(before[0]!.id);
		expect(linked[0]!.importBatchId).toBe('00000000-0000-0000-0000-000000000001');
	});

	it('does not link unrelated transactions', () => {
		const next = indexTransactions([transaction({ date: '2026-02-01' })]);
		const linked = applyPreviousIds(next, [
			{
				id: 'old-id',
				fingerprint: 'old',
				date: '2026-01-01',
				description: 'Coffee',
				previousId: null,
				importBatchId: null
			}
		]);
		expect(linked[0]!.previousId).toBeNull();
	});

	it('computes public IDs from fingerprint and ordinal without the txn index', () => {
		const fingerprint = fingerprintTransaction(transaction({ txnIndex: 99 }));
		expect(publicTransactionId(fingerprint, 1)).toBe(publicTransactionId(fingerprint, 1));
		expect(publicTransactionId(fingerprint, 1)).not.toBe(publicTransactionId(fingerprint, 2));
		expect(publicTransactionId(fingerprint, 1)).toHaveLength(16);
	});
});
