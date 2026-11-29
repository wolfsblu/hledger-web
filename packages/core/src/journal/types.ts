/** Raw hledger transaction status marker as printed by `hledger print -O csv`. */
export type TransactionStatusMarker = '*' | '!' | null;

export type AccountType = 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense' | 'Cash';

export type TagPair = readonly [string, string];

/**
 * A single posting as it appears in `hledger print -O csv`. Multi-commodity
 * postings are split by hledger into one row per commodity, so `index` is the
 * flat row order within the transaction.
 */
export interface JournalPosting {
	index: number;
	account: string;
	/** Canonical decimal string with `.` as the decimal mark. Never a float. */
	quantity: string;
	commodity: string;
	/** Exact positive credit value from the CSV, or null. */
	credit: string | null;
	/** Exact positive debit value from the CSV, or null. */
	debit: string | null;
	status: TransactionStatusMarker;
	comment: string | null;
}

export interface JournalTransaction {
	txnIndex: number;
	date: string;
	date2: string | null;
	status: TransactionStatusMarker;
	code: string | null;
	description: string;
	comment: string | null;
	payee: string;
	postings: JournalPosting[];
	/** Tags are only available from JSON enrichment; empty until then. */
	tags: TagPair[];
}
