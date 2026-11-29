import { sql } from 'drizzle-orm';
import {
	bigint,
	bigserial,
	boolean,
	date,
	index,
	integer,
	jsonb,
	numeric,
	pgTable,
	text,
	timestamp,
	uuid
} from 'drizzle-orm/pg-core';

/**
 * Derived from the journal and safe to rebuild. App state tables will be added
 * in WI-1/WI-4; this is the initial read-model schema.
 */
export const journalState = pgTable('journal_state', {
	path: text('path').primaryKey(),
	mtime: timestamp('mtime', { withTimezone: true }),
	size: bigint('size', { mode: 'number' }),
	hash: text('hash'),
	generation: bigint('generation', { mode: 'number' }).notNull().default(0),
	enrichedAt: timestamp('enriched_at', { withTimezone: true }),
	lastError: text('last_error')
});

export const transactions = pgTable(
	'transactions',
	{
		id: text('id').primaryKey(),
		fingerprint: text('fingerprint').notNull(),
		previousId: text('previous_id'),
		txnIndex: integer('txn_index'),
		date: date('date').notNull(),
		date2: date('date2'),
		status: text('status'),
		code: text('code'),
		description: text('description').notNull(),
		comment: text('comment'),
		payee: text('payee'),
		sourceFile: text('source_file'),
		sourceStart: integer('source_start'),
		sourceEnd: integer('source_end'),
		importBatchId: uuid('import_batch_id'),
		searchText: text('search_text').notNull().default(''),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		index('transactions_date_idx').on(table.date, table.id),
		index('transactions_fingerprint_idx').on(table.fingerprint),
		index('transactions_import_batch_idx').on(table.importBatchId)
	]
);

export const postings = pgTable(
	'postings',
	{
		id: bigserial('id', { mode: 'number' }).primaryKey(),
		txnId: text('txn_id')
			.notNull()
			.references(() => transactions.id, { onDelete: 'cascade' }),
		postingIndex: integer('posting_index').notNull(),
		account: text('account').notNull(),
		quantity: text('quantity').notNull(),
		quantityNum: numeric('quantity_num'),
		commodity: text('commodity').notNull(),
		status: text('status'),
		comment: text('comment'),
		tags: jsonb('tags')
			.$type<unknown[]>()
			.notNull()
			.default(sql`'[]'::jsonb`)
	},
	(table) => [
		index('postings_txn_idx').on(table.txnId),
		index('postings_account_idx').on(table.account)
	]
);

export const accounts = pgTable('accounts', {
	name: text('name').primaryKey(),
	parent: text('parent'),
	depth: integer('depth').notNull(),
	type: text('type'),
	declared: boolean('declared').notNull().default(false),
	firstSeen: date('first_seen'),
	lastSeen: date('last_seen')
});

export type JournalState = typeof journalState.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Posting = typeof postings.$inferSelect;
export type Account = typeof accounts.$inferSelect;
