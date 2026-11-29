import { z } from 'zod';

export const TransactionStatus = z.enum(['cleared', 'pending', 'unmarked']);
export type TransactionStatus = z.infer<typeof TransactionStatus>;

export const AccountType = z.enum([
	'Asset',
	'Liability',
	'Equity',
	'Revenue',
	'Expense',
	'Cash'
]);
export type AccountType = z.infer<typeof AccountType>;

export const TagPair = z.object({ name: z.string(), value: z.string() });
export type TagPair = z.infer<typeof TagPair>;

export const JournalSource = z.object({
	file: z.string(),
	start: z.number().int().nonnegative(),
	end: z.number().int().nonnegative()
});
export type JournalSource = z.infer<typeof JournalSource>;

export const Posting = z.object({
	index: z.number().int().nonnegative(),
	account: z.string(),
	/** Exact decimal string with `.` as the decimal mark. */
	amount: z.string(),
	commodity: z.string(),
	direction: z.enum(['debit', 'credit']),
	status: TransactionStatus,
	comment: z.string().nullable(),
	tags: z.array(TagPair)
});
export type Posting = z.infer<typeof Posting>;

/**
 * A safe, structured highlighted excerpt. `segments` split `text` into matched
 * and unmatched runs so a client never needs to render server-generated HTML.
 */
export const SearchHighlightSegment = z.object({
	text: z.string(),
	match: z.boolean()
});
export type SearchHighlightSegment = z.infer<typeof SearchHighlightSegment>;

export const SearchHighlight = z.object({
	field: z.enum(['description', 'payee']),
	text: z.string(),
	segments: z.array(SearchHighlightSegment)
});
export type SearchHighlight = z.infer<typeof SearchHighlight>;

export const Transaction = z.object({
	id: z.string(),
	date: z.string(),
	date2: z.string().nullable(),
	status: TransactionStatus,
	code: z.string().nullable(),
	description: z.string(),
	comment: z.string().nullable(),
	payee: z.string(),
	postings: z.array(Posting),
	source: JournalSource.nullable(),
	importBatchId: z.string().nullable(),
	tags: z.array(TagPair),
	previousId: z.string().nullable(),
	/** Present for list responses with free-text search. */
	highlight: SearchHighlight.nullable().optional(),
	/** Relevance score (ts_rank) when free text is present. */
	relevance: z.number().nonnegative().optional()
});
export type Transaction = z.infer<typeof Transaction>;

export const TransactionSort = z.enum([
	'date_desc',
	'date_asc',
	'amount_desc',
	'amount_asc',
	'description_asc',
	'description_desc',
	'relevance'
]);
export type TransactionSort = z.infer<typeof TransactionSort>;

export const TransactionsQuery = z.object({
	limit: z.coerce.number().int().min(1).max(200).default(50),
	cursor: z.string().min(1).optional(),
	from: z.iso.date().optional(),
	to: z.iso.date().optional(),
	account: z.string().min(1).optional(),
	q: z.string().min(1).max(500).optional(),
	status: TransactionStatus.optional(),
	minAmount: z.string().regex(/^-?\d+(?:\.\d+)?$/).optional(),
	maxAmount: z.string().regex(/^-?\d+(?:\.\d+)?$/).optional(),
	commodity: z.string().min(1).max(32).optional(),
	/**
	 * Omitted sorts are resolved by the server: relevance when `q` contains free
	 * text, otherwise date descending. See docs/architecture.md §8.
	 */
	sort: TransactionSort.optional()
});
export type TransactionsQuery = z.infer<typeof TransactionsQuery>;

export const TransactionsPage = z.object({
	items: z.array(Transaction),
	nextCursor: z.string().nullable(),
	total: z.number().int().nonnegative(),
	generation: z.number().int().nonnegative(),
	sort: TransactionSort
});
export type TransactionsPage = z.infer<typeof TransactionsPage>;

export const FacetValue = z.object({
	value: z.string(),
	count: z.number().int().nonnegative()
});
export type FacetValue = z.infer<typeof FacetValue>;

export const TagFacetValue = z.object({
	name: z.string(),
	value: z.string().nullable(),
	count: z.number().int().nonnegative()
});
export type TagFacetValue = z.infer<typeof TagFacetValue>;

export const FacetsResponse = z.object({
	total: z.number().int().nonnegative(),
	generation: z.number().int().nonnegative(),
	accounts: z.array(FacetValue),
	payees: z.array(FacetValue),
	tags: z.array(TagFacetValue),
	statuses: z.array(FacetValue),
	commodities: z.array(FacetValue),
	dateRange: z.object({
		min: z.string().nullable(),
		max: z.string().nullable()
	})
});
export type FacetsResponse = z.infer<typeof FacetsResponse>;

export const SavedViewName = z.string().trim().min(1).max(120);
export type SavedViewName = z.infer<typeof SavedViewName>;

export const SavedViewInput = z.object({
	name: SavedViewName,
	query: TransactionsQuery,
	sort: TransactionSort.optional()
});
export type SavedViewInput = z.infer<typeof SavedViewInput>;

export const SavedViewUpdate = z
	.object({
		name: SavedViewName.optional(),
		query: TransactionsQuery.optional(),
		sort: TransactionSort.optional()
	})
	.refine((value) => Object.values(value).some((entry) => entry !== undefined), {
		message: 'At least one of name, query, or sort is required'
	});
export type SavedViewUpdate = z.infer<typeof SavedViewUpdate>;

export const SavedView = z.object({
	id: z.uuid(),
	name: z.string(),
	query: TransactionsQuery,
	sort: TransactionSort,
	createdAt: z.iso.datetime(),
	updatedAt: z.iso.datetime()
});
export type SavedView = z.infer<typeof SavedView>;

export const SavedViewsResponse = z.object({ items: z.array(SavedView) });
export type SavedViewsResponse = z.infer<typeof SavedViewsResponse>;

export const Account = z.object({
	name: z.string(),
	parent: z.string().nullable(),
	depth: z.number().int().positive(),
	type: AccountType.nullable(),
	declared: z.boolean(),
	firstSeen: z.string().nullable(),
	lastSeen: z.string().nullable()
});
export type Account = z.infer<typeof Account>;

export const AccountTreeNode: z.ZodType<AccountTreeNode> = z.lazy(() =>
	z.object({
		name: z.string(),
		parent: z.string().nullable(),
		depth: z.number().int().positive(),
		type: AccountType.nullable(),
		declared: z.boolean(),
		firstSeen: z.string().nullable(),
		lastSeen: z.string().nullable(),
		children: z.array(AccountTreeNode)
	})
);
export interface AccountTreeNode {
	name: string;
	parent: string | null;
	depth: number;
	type: AccountType | null;
	declared: boolean;
	firstSeen: string | null;
	lastSeen: string | null;
	children: AccountTreeNode[];
}

export const AccountsResponse = z.object({ items: z.array(Account) });
export type AccountsResponse = z.infer<typeof AccountsResponse>;

export const AccountTreeResponse = z.object({
	items: z.array(AccountTreeNode)
});
export type AccountTreeResponse = z.infer<typeof AccountTreeResponse>;

export const MetaResponse = z.object({
	payees: z.array(z.string()),
	tags: z.array(z.string()),
	commodities: z.array(z.string()),
	hledgerVersion: z.string().nullable()
});
export type MetaResponse = z.infer<typeof MetaResponse>;

export const JournalSyncState = z.enum(['unconfigured', 'idle', 'syncing', 'ok', 'error']);
export type JournalSyncState = z.infer<typeof JournalSyncState>;

export const JournalError = z.object({
	message: z.string(),
	file: z.string().nullable(),
	line: z.number().int().positive().nullable(),
	column: z.number().int().positive().nullable(),
	at: z.string()
});
export type JournalError = z.infer<typeof JournalError>;

export const JournalCounts = z.object({
	transactions: z.number().int().nonnegative(),
	postings: z.number().int().nonnegative(),
	accounts: z.number().int().nonnegative(),
	files: z.number().int().nonnegative()
});
export type JournalCounts = z.infer<typeof JournalCounts>;

export const JournalSyncInfo = z.object({
	running: z.boolean(),
	queued: z.boolean(),
	lastDurationMs: z.number().int().nonnegative().nullable(),
	lastReason: z.string().nullable(),
	lastSkipped: z.string().nullable()
});
export type JournalSyncInfo = z.infer<typeof JournalSyncInfo>;

export const JournalStatus = z.object({
	journalPath: z.string().nullable(),
	state: JournalSyncState,
	generation: z.number().int().nonnegative(),
	hash: z.string().nullable(),
	lastSyncAt: z.string().nullable(),
	lastSuccessAt: z.string().nullable(),
	lastError: JournalError.nullable(),
	counts: JournalCounts,
	sync: JournalSyncInfo,
	hledgerVersion: z.string().nullable()
});
export type JournalStatus = z.infer<typeof JournalStatus>;

export const SyncResponse = z.object({
	accepted: z.boolean(),
	coalesced: z.boolean(),
	status: JournalStatus
});
export type SyncResponse = z.infer<typeof SyncResponse>;

export const JournalUpdatedEvent = z.object({
	type: z.literal('journal:updated'),
	generation: z.number().int().positive(),
	at: z.string()
});
export type JournalUpdatedEvent = z.infer<typeof JournalUpdatedEvent>;

export const JournalStatusEvent = z.object({
	type: z.literal('journal:status'),
	status: JournalStatus
});
export type JournalStatusEvent = z.infer<typeof JournalStatusEvent>;

export const JournalEvent = z.discriminatedUnion('type', [JournalUpdatedEvent, JournalStatusEvent]);
export type JournalEvent = z.infer<typeof JournalEvent>;

export const JournalHealth = z.object({
	generation: z.number().int().nonnegative(),
	lastSyncAt: z.string().nullable(),
	lastSuccessAt: z.string().nullable(),
	transactionCount: z.number().int().nonnegative(),
	lastError: z.string().nullable()
});
export type JournalHealth = z.infer<typeof JournalHealth>;
