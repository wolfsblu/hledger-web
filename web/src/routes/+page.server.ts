import type { Transaction, TransactionsPage } from '@hledger-web/contracts';
import { datePresetRange } from '$lib/dates';
import { compareDecimalMagnitude, decimalShare, sumAmounts } from '$lib/money';
import { serverApi } from '$lib/api/server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => {
	const api = serverApi(fetch);
	const now = new Date();
	try {
		const recent = await api.listTransactions({ limit: 100, sort: 'date_desc' });
		const allOutflows = summarizeOutflows(recent.items);
		return {
			recent,
			outflows: allOutflows.slice(0, 6),
			outflowTotal: totalOutflow(allOutflows),
			quick: {
				thisMonth: datePresetRange('this-month', now),
				last30: datePresetRange('last30', now)
			},
			error: null
		};
	} catch (error) {
		return {
			recent: null as TransactionsPage | null,
			outflows: [],
			outflowTotal: null,
			quick: {
				thisMonth: datePresetRange('this-month', now),
				last30: datePresetRange('last30', now)
			},
			error: error instanceof Error ? error.message : 'Recent transactions could not be loaded'
		};
	}
};

export interface OutflowRow {
	account: string;
	commodity: string;
	amount: string;
	count: number;
	share: number;
}

function summarizeOutflows(items: Transaction[]): OutflowRow[] {
	const buckets = new Map<string, { amounts: string[]; commodity: string; count: number }>();
	for (const transaction of items) {
		for (const posting of transaction.postings) {
			if (!posting.account.startsWith('expenses:')) continue;
			if (posting.amount.startsWith('-')) continue;
			const key = `${posting.account}\u0000${posting.commodity}`;
			const bucket = buckets.get(key) ?? {
				amounts: [],
				commodity: posting.commodity,
				count: 0
			};
			bucket.amounts.push(posting.amount);
			bucket.count += 1;
			buckets.set(key, bucket);
		}
	}

	const rows = Array.from(buckets, ([key, bucket]) => ({
		account: key.split('\u0000')[0] ?? key,
		commodity: bucket.commodity,
		amount: sumAmounts(bucket.amounts) ?? '0',
		count: bucket.count
	}));

	const sorted = rows.sort((left, right) => compareDecimalMagnitude(right.amount, left.amount));
	const largest = sorted[0];
	return sorted.map((row) => ({
		...row,
		share: largest ? decimalShare(row.amount, largest.amount) : 0
	}));
}

function totalOutflow(rows: OutflowRow[]): { amount: string; commodity: string } | null {
	const first = rows[0];
	if (!first) return null;
	const sameCommodity = rows.filter((row) => row.commodity === first.commodity);
	const amount = sumAmounts(sameCommodity.map((row) => row.amount));
	if (!amount) return null;
	return { amount, commodity: first.commodity };
}
