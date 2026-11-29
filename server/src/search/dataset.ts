import { normalizeSearchText, type TagPair } from '@hledger-web/core';
import type { PostingInsertRow, TransactionInsertRow } from '../journal/index-model.js';

export const SEARCH_MERCHANTS = [
	'BLUE BOTTLE COFFEE',
	'STARBUCKS #1234',
	'AMAZON MKTPLACE PMTS',
	'WHOLE FOODS MARKET',
	'UBER TRIP',
	'SHELL OIL 5744',
	'NETFLIX.COM',
	'COMCAST CABLE',
	'TRADER JOES #221',
	'TARGET T-1234'
];

export const SEARCH_CATEGORIES = [
	'expenses:food',
	'expenses:shopping',
	'expenses:transport',
	'expenses:utilities',
	'expenses:subscriptions'
];

export interface SearchDataset {
	transactions: TransactionInsertRow[];
	postings: PostingInsertRow[];
}

/**
 * Synthetic, deterministic read-model rows for search/facet benchmarks. No
 * hledger process is involved; this isolates the Postgres query path.
 */
export function generateSearchDataset(count: number): SearchDataset {
	const transactions: TransactionInsertRow[] = [];
	const postings: PostingInsertRow[] = [];
	const start = Date.UTC(2020, 0, 1);

	for (let index = 0; index < count; index += 1) {
		const id = index.toString(16).padStart(16, '0');
		const date = new Date(start + Math.floor((index * 86_400_000) / 5)).toISOString().slice(0, 10);
		const merchant = SEARCH_MERCHANTS[index % SEARCH_MERCHANTS.length]!;
		const category = SEARCH_CATEGORIES[index % SEARCH_CATEGORIES.length]!;
		const amount = ((index % 37) + 1) * 3.17;
		const quantity = amount.toFixed(2);
		const description = `${merchant} ${index}`;
		const status = index % 11 === 0 ? '*' : index % 17 === 0 ? '!' : null;
		const tag: TagPair[] =
			index % 200 === 0 ? [['reviewed', 'yes']] : index % 251 === 0 ? [['flagged', '']] : [];

		transactions.push({
			id,
			fingerprint: `benchmark-${index}`,
			ordinal: 1,
			previousId: null,
			importBatchId: null,
			txnIndex: index + 1,
			date,
			date2: null,
			status,
			code: null,
			description,
			comment: null,
			payee: merchant,
			postings: [],
			tags: [],
			searchText: normalizeSearchText(
				[description, merchant, category, 'assets bank checking', 'reviewed yes'].join(' ')
			)
		});

		postings.push({
			txnId: id,
			postingIndex: 0,
			account: category,
			quantity,
			quantityNum: quantity,
			commodity: '$',
			credit: null,
			debit: null,
			status: null,
			comment: null,
			tags: tag
		});
		postings.push({
			txnId: id,
			postingIndex: 1,
			account: 'assets:bank:checking',
			quantity: quantity.startsWith('-') ? quantity.slice(1) : `-${quantity}`,
			quantityNum: quantity.startsWith('-') ? quantity.slice(1) : `-${quantity}`,
			commodity: '$',
			credit: null,
			debit: null,
			status: null,
			comment: null,
			tags: []
		});
	}

	return { transactions, postings };
}
