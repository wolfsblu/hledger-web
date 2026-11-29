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
	previousId: z.string().nullable()
});
export type Transaction = z.infer<typeof Transaction>;

export const TransactionSort = z.enum([
	'date_desc',
	'date_asc',
	'amount_desc',
	'amount_asc',
	'description_asc',
	'description_desc'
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
	sort: TransactionSort.default('date_desc')
});
export type TransactionsQuery = z.infer<typeof TransactionsQuery>;

export const TransactionsPage = z.object({
	items: z.array(Transaction),
	nextCursor: z.string().nullable(),
	total: z.number().int().nonnegative(),
	generation: z.number().int().nonnegative()
});
export type TransactionsPage = z.infer<typeof TransactionsPage>;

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

export const AccountTreeResponse = z.object({ items: z.array(AccountTreeNode) });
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

export const JournalEvent = z.discriminatedUnion('type', [
	JournalUpdatedEvent,
	JournalStatusEvent
]);
export type JournalEvent = z.infer<typeof JournalEvent>;

export const JournalHealth = z.object({
	generation: z.number().int().nonnegative(),
	lastSyncAt: z.string().nullable(),
	lastSuccessAt: z.string().nullable(),
	transactionCount: z.number().int().nonnegative(),
	lastError: z.string().nullable()
});
export type JournalHealth = z.infer<typeof JournalHealth>;
