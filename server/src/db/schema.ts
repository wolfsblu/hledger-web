import { sql } from 'drizzle-orm';
import {
	bigint,
	bigserial,
	boolean,
	customType,
	date,
	index,
	integer,
	jsonb,
	numeric,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';
import type { TagPair } from '@hledger-web/core';
import type { TransactionsQuery } from '@hledger-web/contracts';

const tsvector = customType<{ data: string; driverData: string }>({
	dataType() {
		return 'tsvector';
	}
});

export interface JournalFileState {
	path: string;
	hash: string;
	size: number;
}

/**
 * Derived from the journal and safe to rebuild. App state tables will be added
 * by later work items; this is the read-model schema.
 */
export const journalState = pgTable('journal_state', {
	path: text('path').primaryKey(),
	mtime: timestamp('mtime', { withTimezone: true }),
	size: bigint('size', { mode: 'number' }),
	hash: text('hash'),
	generation: bigint('generation', { mode: 'number' }).notNull().default(0),
	fileCount: integer('file_count').notNull().default(0),
	files: jsonb('files')
		.$type<JournalFileState[]>()
		.notNull()
		.default(sql`'[]'::jsonb`),
	transactionCount: integer('transaction_count').notNull().default(0),
	postingCount: integer('posting_count').notNull().default(0),
	accountCount: integer('account_count').notNull().default(0),
	lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
	lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
	lastError: text('last_error'),
	lastErrorAt: timestamp('last_error_at', { withTimezone: true }),
	lastErrorFile: text('last_error_file'),
	lastErrorLine: integer('last_error_line'),
	lastErrorColumn: integer('last_error_column'),
	durationMs: integer('duration_ms'),
	enrichedAt: timestamp('enriched_at', { withTimezone: true })
});

export const transactions = pgTable(
	'transactions',
	{
		id: text('id').primaryKey(),
		fingerprint: text('fingerprint').notNull(),
		ordinal: integer('ordinal').notNull().default(1),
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
		tags: jsonb('tags')
			.$type<TagPair[]>()
			.notNull()
			.default(sql`'[]'::jsonb`),
		searchText: text('search_text').notNull().default(''),
		search: tsvector('search').generatedAlwaysAs(
			sql`to_tsvector('simple', coalesce("search_text", ''))`
		),
		enrichedAt: timestamp('enriched_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		index('transactions_date_idx').on(table.date, table.id),
		index('transactions_fingerprint_idx').on(table.fingerprint),
		uniqueIndex('transactions_fingerprint_ordinal_idx').on(table.fingerprint, table.ordinal),
		index('transactions_import_batch_idx').on(table.importBatchId),
		index('transactions_description_trgm_idx').using('gin', sql`${table.description} gin_trgm_ops`),
		index('transactions_payee_trgm_idx').using('gin', sql`${table.payee} gin_trgm_ops`),
		index('transactions_comment_trgm_idx').using('gin', sql`${table.comment} gin_trgm_ops`),
		index('transactions_search_idx').using('gin', table.search),
		index('transactions_tags_idx').using('gin', sql`${table.tags} jsonb_path_ops`)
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
		credit: text('credit'),
		debit: text('debit'),
		status: text('status'),
		comment: text('comment'),
		tags: jsonb('tags')
			.$type<TagPair[]>()
			.notNull()
			.default(sql`'[]'::jsonb`)
	},
	(table) => [
		index('postings_txn_idx').on(table.txnId),
		index('postings_account_idx').on(table.account),
		index('postings_tags_idx').using('gin', sql`${table.tags} jsonb_path_ops`)
	]
);

export const accounts = pgTable(
	'accounts',
	{
		name: text('name').primaryKey(),
		parent: text('parent'),
		depth: integer('depth').notNull(),
		type: text('type'),
		declared: boolean('declared').notNull().default(false),
		firstSeen: date('first_seen'),
		lastSeen: date('last_seen')
	},
	(table) => [index('accounts_parent_idx').on(table.parent)]
);

/**
 * App state: saved views are not derived from the journal and are never
 * truncated by a resync. `query` is a validated `TransactionsQuery`; `sort` is
 * kept separately for a stable, typed column.
 */
export const savedViews = pgTable(
	'saved_views',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		name: text('name').notNull(),
		query: jsonb('query').$type<TransactionsQuery>().notNull(),
		sort: text('sort').notNull().default('date_desc'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [index('saved_views_name_idx').on(table.name)]
);

export type JournalState = typeof journalState.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Posting = typeof postings.$inferSelect;
export type Account = typeof accounts.$inferSelect;
export type SavedViewRow = typeof savedViews.$inferSelect;
