import {
	accountDepth,
	accountParent,
	buildSearchText,
	type AccountType,
	type AccountTypeEntry,
	type TagPair
} from '@hledger-web/core';
import type { IndexedTransaction } from './ids.js';

export interface AccountIndexRow {
	name: string;
	parent: string | null;
	depth: number;
	type: AccountType | null;
	declared: boolean;
	firstSeen: string | null;
	lastSeen: string | null;
}

export interface PostingInsertRow {
	txnId: string;
	postingIndex: number;
	account: string;
	quantity: string;
	quantityNum: string;
	commodity: string;
	credit: string | null;
	debit: string | null;
	status: string | null;
	comment: string | null;
	tags: TagPair[];
}

export interface TransactionInsertRow extends IndexedTransaction {
	searchText: string;
}

export interface ReadModel {
	transactions: TransactionInsertRow[];
	postings: PostingInsertRow[];
	accounts: AccountIndexRow[];
}

/**
 * Build all derived rows in memory before touching the database. A parse or
 * validation failure therefore cannot erase the last good generation.
 */
export function buildReadModel(
	transactions: IndexedTransaction[],
	accountTypes: AccountTypeEntry[],
	declaredAccounts: ReadonlySet<string>
): ReadModel {
	const transactionRows: TransactionInsertRow[] = [];
	const postingRows: PostingInsertRow[] = [];
	const seenAccounts = new Map<
		string,
		{ firstSeen: string | null; lastSeen: string | null }
	>();

	for (const transaction of transactions) {
		const accounts = [...new Set(transaction.postings.map((posting) => posting.account))];
		const searchText = buildSearchText({
			description: transaction.description,
			payee: transaction.payee,
			comment: transaction.comment,
			code: transaction.code,
			accounts,
			tags: transaction.tags
		});

		transactionRows.push({ ...transaction, searchText });

		for (const posting of transaction.postings) {
			postingRows.push({
				txnId: transaction.id,
				postingIndex: posting.index,
				account: posting.account,
				quantity: posting.quantity,
				quantityNum: posting.quantity,
				commodity: posting.commodity,
				credit: posting.credit,
				debit: posting.debit,
				status: posting.status,
				comment: posting.comment,
				tags: []
			});

			const seen = seenAccounts.get(posting.account);
			if (!seen) {
				seenAccounts.set(posting.account, {
					firstSeen: transaction.date,
					lastSeen: transaction.date
				});
			} else {
				if (!seen.firstSeen || transaction.date < seen.firstSeen) seen.firstSeen = transaction.date;
				if (!seen.lastSeen || transaction.date > seen.lastSeen) seen.lastSeen = transaction.date;
			}
		}
	}

	const types = new Map(accountTypes.map((entry) => [entry.name, entry.type]));
	const accountNames = new Set<string>([
		...seenAccounts.keys(),
		...types.keys(),
		...declaredAccounts
	]);

	const accounts: AccountIndexRow[] = [...accountNames].sort(compareStrings).map((name) => {
		const seen = seenAccounts.get(name);
		return {
			name,
			parent: accountParent(name),
			depth: accountDepth(name),
			type: types.get(name) ?? null,
			declared: declaredAccounts.has(name),
			firstSeen: seen?.firstSeen ?? null,
			lastSeen: seen?.lastSeen ?? null
		};
	});

	return { transactions: transactionRows, postings: postingRows, accounts };
}

/** Top-level `account NAME  ; ...` directives from raw journal text. */
export function parseDeclaredAccounts(text: string): Set<string> {
	const names = new Set<string>();
	for (const rawLine of text.split(/\r?\n/)) {
		if (rawLine.startsWith(' ') || rawLine.startsWith('\t')) continue;
		const match = /^account\s+(.+?)(?:\s*;.*)?$/.exec(rawLine.trimEnd());
		if (!match?.[1]) continue;
		const name = match[1].trim();
		if (name !== '') names.add(name);
	}
	return names;
}

function compareStrings(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}
