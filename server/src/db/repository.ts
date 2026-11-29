import type { Pool, PoolClient } from 'pg';
import './pg-types.js';
import type {
	Account as AccountDto,
	AccountType,
	FacetValue,
	FacetsResponse,
	JournalCounts,
	Posting as PostingDto,
	SavedView,
	SavedViewInput,
	SavedViewUpdate,
	SearchHighlight,
	TagFacetValue,
	Transaction as TransactionDto,
	TransactionSort,
	TransactionsPage,
	TransactionsQuery,
	TransactionStatus
} from '@hledger-web/contracts';
import type { TagPair as JournalTagPair } from '@hledger-web/core';
import type { JournalFileState, SavedViewRow } from './schema.js';
import type {
	AccountIndexRow,
	PostingInsertRow,
	TransactionInsertRow
} from '../journal/index-model.js';
import type {
	EnrichmentPostingUpdate,
	EnrichmentTransactionUpdate
} from '../journal/enrichment.js';
import type { ExistingTransactionSnapshot } from '../journal/ids.js';
import { copyRows } from './copy.js';
import {
	addTransactionFilters,
	cursorCondition,
	FilterBuilder,
	orderClause,
	pageOrderClause,
	planTransactionSearch,
	rankExpression,
	type TransactionSearchPlan
} from './search-query.js';

export interface JournalStateSnapshot {
	path: string;
	mtime: Date | null;
	size: number | null;
	hash: string | null;
	generation: number;
	fileCount: number;
	files: JournalFileState[];
	transactionCount: number;
	postingCount: number;
	accountCount: number;
	lastAttemptAt: Date | null;
	lastSuccessAt: Date | null;
	lastError: string | null;
	lastErrorAt: Date | null;
	lastErrorFile: string | null;
	lastErrorLine: number | null;
	lastErrorColumn: number | null;
	durationMs: number | null;
	enrichedAt: Date | null;
}

interface JournalStateRow {
	path: string;
	mtime: Date | null;
	size: string | null;
	hash: string | null;
	generation: string;
	file_count: number;
	files: JournalFileState[];
	transaction_count: number;
	posting_count: number;
	account_count: number;
	last_attempt_at: Date | null;
	last_success_at: Date | null;
	last_error: string | null;
	last_error_at: Date | null;
	last_error_file: string | null;
	last_error_line: number | null;
	last_error_column: number | null;
	duration_ms: number | null;
	enriched_at: Date | null;
}

export interface ReplaceReadModelInput {
	path: string;
	hash: string;
	mtime: Date | null;
	size: number;
	files: JournalFileState[];
	transactions: TransactionInsertRow[];
	postings: PostingInsertRow[];
	accounts: AccountIndexRow[];
	durationMs: number;
}

export interface SyncErrorInput {
	path: string;
	message: string;
	file: string | null;
	line: number | null;
	column: number | null;
	durationMs: number;
}

export interface TransactionCursor {
	sort: TransactionSort;
	value: string;
	id: string;
}

interface TransactionRow {
	id: string;
	date: string;
	date2: string | null;
	status: string | null;
	code: string | null;
	description: string;
	comment: string | null;
	payee: string | null;
	source_file: string | null;
	source_start: number | null;
	source_end: number | null;
	import_batch_id: string | null;
	tags: JournalTagPair[];
	previous_id: string | null;
	amount_sort: string | null;
	description_sort: string;
	rank_sort: string | null;
	description_highlight: string | null;
	payee_highlight: string | null;
	postings: RawPosting[];
}

interface RawPosting {
	posting_index: number;
	account: string;
	quantity: string;
	commodity: string;
	credit: string | null;
	debit: string | null;
	status: string | null;
	comment: string | null;
	tags: JournalTagPair[];
}

export class JournalRepository {
	readonly #pool: Pool;
	readonly #activeJournalPath: string | null;

	constructor(pool: Pool, activeJournalPath?: string) {
		this.#pool = pool;
		this.#activeJournalPath = activeJournalPath ?? null;
	}

	async getState(path: string): Promise<JournalStateSnapshot | null> {
		const result = await this.#pool.query<JournalStateRow>(
			'select * from journal_state where path = $1',
			[path]
		);
		const row = result.rows[0];
		if (!row) return null;
		return {
			path: row.path,
			mtime: row.mtime,
			size: row.size === null ? null : Number(row.size),
			hash: row.hash,
			generation: Number(row.generation),
			fileCount: row.file_count,
			files: row.files ?? [],
			transactionCount: row.transaction_count,
			postingCount: row.posting_count,
			accountCount: row.account_count,
			lastAttemptAt: row.last_attempt_at,
			lastSuccessAt: row.last_success_at,
			lastError: row.last_error,
			lastErrorAt: row.last_error_at,
			lastErrorFile: row.last_error_file,
			lastErrorLine: row.last_error_line,
			lastErrorColumn: row.last_error_column,
			durationMs: row.duration_ms,
			enrichedAt: row.enriched_at
		};
	}

	async getGeneration(): Promise<number> {
		if (this.#activeJournalPath) {
			const result = await this.#pool.query<{ generation: string }>(
				'select generation::text from journal_state where path = $1',
				[this.#activeJournalPath]
			);
			return Number(result.rows[0]?.generation ?? 0);
		}
		const result = await this.#pool.query<{ generation: string }>(
			'select coalesce(max(generation), 0)::text as generation from journal_state'
		);
		return Number(result.rows[0]?.generation ?? 0);
	}

	async getExistingSnapshots(): Promise<ExistingTransactionSnapshot[]> {
		const result = await this.#pool.query<{
			id: string;
			fingerprint: string;
			date: string;
			description: string;
			previous_id: string | null;
			import_batch_id: string | null;
		}>('select id, fingerprint, date, description, previous_id, import_batch_id from transactions');
		return result.rows.map((row) => ({
			id: row.id,
			fingerprint: row.fingerprint,
			date: row.date,
			description: row.description,
			previousId: row.previous_id,
			importBatchId: row.import_batch_id
		}));
	}

	async replaceReadModel(input: ReplaceReadModelInput): Promise<{ generation: number }> {
		const client = await this.#pool.connect();
		try {
			await client.query('begin');
			const state = await client.query<{ generation: string }>(
				'select generation::text from journal_state where path = $1 for update',
				[input.path]
			);
			const generation = Number(state.rows[0]?.generation ?? 0) + 1;

			// The read model is disposable. If a future app-state table adds an FK to
			// transactions, switch this to DELETE/TRUNCATE ... CASCADE and keep the
			// app-state rows; do not silently truncate app state.
			await client.query('truncate table postings, transactions, accounts restart identity');

			if (input.transactions.length > 0) {
				await insertTransactions(client, input.transactions);
			}
			if (input.postings.length > 0) {
				await insertPostings(client, input.postings);
			}
			if (input.accounts.length > 0) {
				await insertAccounts(client, input.accounts);
			}

			await client.query(
				`insert into journal_state (
					path, mtime, size, hash, generation, file_count, files,
					transaction_count, posting_count, account_count,
					last_attempt_at, last_success_at, duration_ms,
					last_error, last_error_at, last_error_file, last_error_line, last_error_column,
					enriched_at
				) values (
					$1, $2, $3, $4, $5, $6, $7::jsonb,
					$8, $9, $10,
					now(), now(), $11,
					null, null, null, null, null,
					null
				)
				on conflict (path) do update set
					mtime = excluded.mtime,
					size = excluded.size,
					hash = excluded.hash,
					generation = excluded.generation,
					file_count = excluded.file_count,
					files = excluded.files,
					transaction_count = excluded.transaction_count,
					posting_count = excluded.posting_count,
					account_count = excluded.account_count,
					last_attempt_at = now(),
					last_success_at = now(),
					duration_ms = excluded.duration_ms,
					last_error = null,
					last_error_at = null,
					last_error_file = null,
					last_error_line = null,
					last_error_column = null,
					enriched_at = null`,
				[
					input.path,
					input.mtime,
					input.size,
					input.hash,
					generation,
					input.files.length,
					JSON.stringify(input.files),
					input.transactions.length,
					input.postings.length,
					input.accounts.length,
					input.durationMs
				]
			);

			await client.query('commit');
			return { generation };
		} catch (error) {
			await client.query('rollback').catch(() => undefined);
			throw error;
		} finally {
			client.release();
		}
	}

	async recordSyncError(input: SyncErrorInput): Promise<void> {
		await this.#pool.query(
			`insert into journal_state (
				path, generation, last_attempt_at, last_error, last_error_at,
				last_error_file, last_error_line, last_error_column, duration_ms
			) values ($1, 0, now(), $2, now(), $3, $4, $5, $6)
			on conflict (path) do update set
				last_attempt_at = now(),
				last_error = excluded.last_error,
				last_error_at = now(),
				last_error_file = excluded.last_error_file,
				last_error_line = excluded.last_error_line,
				last_error_column = excluded.last_error_column,
				duration_ms = excluded.duration_ms`,
			[input.path, input.message, input.file, input.line, input.column, input.durationMs]
		);
	}

	async markEnriched(path: string, generation: number, hash: string): Promise<void> {
		await this.#pool.query(
			`update journal_state
			 set enriched_at = now()
			 where path = $1 and generation = $2 and hash = $3`,
			[path, generation, hash]
		);
	}

	async applyEnrichment(input: {
		path: string;
		generation: number;
		hash: string;
		transactions: EnrichmentTransactionUpdate[];
		postings: EnrichmentPostingUpdate[];
	}): Promise<boolean> {
		const client = await this.#pool.connect();
		try {
			await client.query('begin');
			const state = await client.query<{ generation: string; hash: string | null }>(
				'select generation::text, hash from journal_state where path = $1 for update',
				[input.path]
			);
			const current = state.rows[0];
			if (
				!current ||
				Number(current.generation) !== input.generation ||
				current.hash !== input.hash
			) {
				await client.query('rollback');
				return false;
			}

			if (input.transactions.length > 0) {
				await client.query(
					`update transactions t set
						comment = x.comment,
						payee = x.payee,
						tags = coalesce(x.tags, t.tags),
						source_file = x.source_file,
						source_start = x.source_start,
						source_end = x.source_end,
						search_text = x.search_text,
						enriched_at = now(),
						updated_at = now()
					from jsonb_to_recordset($1::jsonb) as x(
						id text, comment text, payee text, tags jsonb, source_file text,
						source_start int, source_end int, search_text text
					)
					where t.id = x.id`,
					[
						JSON.stringify(
							input.transactions.map((transaction) => ({
								id: transaction.id,
								comment: transaction.comment,
								payee: transaction.payee,
								tags: transaction.tags,
								source_file: transaction.sourceFile,
								source_start: transaction.sourceStart,
								source_end: transaction.sourceEnd,
								search_text: transaction.searchText
							}))
						)
					]
				);
			}

			if (input.postings.length > 0) {
				await client.query(
					`update postings p set
						status = x.status,
						comment = x.comment,
						tags = coalesce(x.tags, p.tags)
					from jsonb_to_recordset($1::jsonb) as x(
						txn_id text, posting_index int, status text, comment text, tags jsonb
					)
					where p.txn_id = x.txn_id and p.posting_index = x.posting_index`,
					[
						JSON.stringify(
							input.postings.map((posting) => ({
								txn_id: posting.txnId,
								posting_index: posting.postingIndex,
								status: posting.status,
								comment: posting.comment,
								tags: posting.tags
							}))
						)
					]
				);
			}

			await client.query(
				`update journal_state set enriched_at = now()
				 where path = $1 and generation = $2 and hash = $3`,
				[input.path, input.generation, input.hash]
			);
			await client.query('commit');
			return true;
		} catch (error) {
			await client.query('rollback').catch(() => undefined);
			throw error;
		} finally {
			client.release();
		}
	}

	async listTransactions(
		query: TransactionsQuery,
		cursor: TransactionCursor | null,
		plan?: TransactionSearchPlan
	): Promise<TransactionsPage> {
		const searchPlan = plan ?? requireSearchPlan(query);
		const filters = new FilterBuilder();
		const freeTextParameter = addTransactionFilters(filters, query, searchPlan.search);
		const rankSql = rankExpression(freeTextParameter);

		const totalResult = await this.#pool.query<{ total: number }>(
			`select count(*)::int as total from transactions t ${filters.whereClause()}`,
			filters.values
		);
		const total = totalResult.rows[0]?.total ?? 0;

		const pageFilters = filters.clone();
		if (cursor) {
			const valueParameter = pageFilters.addParameter(cursor.value);
			const idParameter = pageFilters.addParameter(cursor.id);
			pageFilters.and(cursorCondition(searchPlan.sort, rankSql, valueParameter, idParameter), []);
		}
		const limitParameter = pageFilters.addParameter(query.limit + 1);
		const tsQuery =
			freeTextParameter === null
				? 'null::text'
				: `websearch_to_tsquery('simple', $${freeTextParameter})`;

		const result = await this.#pool.query<TransactionRow>(
			`select
				page.*,
				${
					freeTextParameter === null
						? 'null::text'
						: `ts_headline('simple', page.description, ${tsQuery}, 'StartSel=\u0001,StopSel=\u0002,MaxWords=24,MinWords=5,MaxFragments=1')`
				} as description_highlight,
				${
					freeTextParameter === null
						? 'null::text'
						: `ts_headline('simple', coalesce(page.payee, ''), ${tsQuery}, 'StartSel=\u0001,StopSel=\u0002,MaxWords=24,MinWords=5,MaxFragments=1')`
				} as payee_highlight
			 from (
				select
					t.id, t.date, t.date2, t.status, t.code, t.description, t.comment, t.payee,
					t.source_file, t.source_start, t.source_end, t.import_batch_id, t.tags, t.previous_id,
					coalesce((select max(abs(p.quantity_num)) from postings p where p.txn_id = t.id), 0)::text as amount_sort,
					lower(t.description) as description_sort,
					${rankSql} as rank_sort,
					(
						select coalesce(json_agg(json_build_object(
							'posting_index', p.posting_index,
							'account', p.account,
							'quantity', p.quantity,
							'commodity', p.commodity,
							'credit', p.credit,
							'debit', p.debit,
							'status', p.status,
							'comment', p.comment,
							'tags', p.tags
						) order by p.posting_index), '[]'::json)
						from postings p where p.txn_id = t.id
					) as postings
				 from transactions t
				 ${pageFilters.whereClause()}
				 order by ${orderClause(searchPlan.sort, rankSql)}
				 limit $${limitParameter}
			 ) page
			 order by ${pageOrderClause(searchPlan.sort)}`,
			pageFilters.values
		);

		const hasMore = result.rows.length > query.limit;
		const rows = hasMore ? result.rows.slice(0, query.limit) : result.rows;
		const items = rows.map((row) =>
			toTransactionDto(row, {
				freeText: freeTextParameter !== null,
				highlighted: true
			})
		);
		const last = rows[rows.length - 1];
		const nextCursor = hasMore && last ? encodeTransactionCursor(searchPlan.sort, last) : null;
		const generation = await this.getGeneration();

		return { items, nextCursor, total, generation, sort: searchPlan.sort };
	}

	async getTransaction(id: string): Promise<TransactionDto | null> {
		const result = await this.#pool.query<TransactionRow>(
			`select
				t.id, t.date, t.date2, t.status, t.code, t.description, t.comment, t.payee,
				t.source_file, t.source_start, t.source_end, t.import_batch_id, t.tags, t.previous_id,
				coalesce((select max(abs(p.quantity_num)) from postings p where p.txn_id = t.id), 0)::text as amount_sort,
				lower(t.description) as description_sort,
				0::numeric as rank_sort,
				null::text as description_highlight,
				null::text as payee_highlight,
				(
					select coalesce(json_agg(json_build_object(
						'posting_index', p.posting_index,
						'account', p.account,
						'quantity', p.quantity,
						'commodity', p.commodity,
						'credit', p.credit,
						'debit', p.debit,
						'status', p.status,
						'comment', p.comment,
						'tags', p.tags
					) order by p.posting_index), '[]'::json)
					from postings p where p.txn_id = t.id
				) as postings
			 from transactions t
			 where t.id = $1`,
			[id]
		);
		const row = result.rows[0];
		return row ? toTransactionDto(row, { freeText: false, highlighted: false }) : null;
	}

	async getFacets(query: TransactionsQuery, plan?: TransactionSearchPlan): Promise<FacetsResponse> {
		const searchPlan = plan ?? requireSearchPlan(query);
		const filters = new FilterBuilder();
		addTransactionFilters(filters, query, searchPlan.search);

		const result = await this.#queryFacets(filters);
		const row = result.rows[0];
		const generation = await this.getGeneration();
		return {
			total: row?.total ?? 0,
			generation,
			accounts: row?.accounts ?? [],
			payees: row?.payees ?? [],
			tags: row?.tags ?? [],
			statuses: row?.statuses ?? [],
			commodities: row?.commodities ?? [],
			dateRange: {
				min: row?.date_min ?? null,
				max: row?.date_max ?? null
			}
		};
	}

	async #queryFacets(filters: FilterBuilder): Promise<{
		rows: Array<{
			total: number;
			accounts: FacetValue[];
			payees: FacetValue[];
			tags: TagFacetValue[];
			statuses: FacetValue[];
			commodities: FacetValue[];
			date_min: string | null;
			date_max: string | null;
		}>;
	}> {
		const client = await this.#pool.connect();
		try {
			await client.query('begin');
			// Facets are an OLTP aggregate with a high plan cost. PostgreSQL's JIT
			// compilation costs more than the query itself on 20k transactions.
			await client.query('set local jit = off');
			const result = await client.query<{
				total: number;
				accounts: FacetValue[];
				payees: FacetValue[];
				tags: TagFacetValue[];
				statuses: FacetValue[];
				commodities: FacetValue[];
				date_min: string | null;
				date_max: string | null;
			}>(
				`with matched as materialized (
					select t.id, t.date, t.payee, t.description, t.status, t.tags
					from transactions t
					${filters.whereClause()}
				),
				tag_pairs as (
					select m.id as txn_id, tag->>0 as name, tag->>1 as value
					from matched m
					cross join lateral jsonb_array_elements(m.tags) tag
					where jsonb_array_length(m.tags) > 0
					union all
					select p.txn_id, tag->>0 as name, tag->>1 as value
					from matched m
					join postings p on p.txn_id = m.id
					cross join lateral jsonb_array_elements(p.tags) tag
					where jsonb_array_length(p.tags) > 0
				)
				select
					(select count(*)::int from matched) as total,
					coalesce((
						select jsonb_agg(jsonb_build_object('value', value, 'count', count) order by count desc, value)
						from (
							select p.account as value, count(distinct m.id)::int as count
							from matched m
							join postings p on p.txn_id = m.id
							group by p.account
						) facets
					), '[]'::jsonb) as accounts,
					coalesce((
						select jsonb_agg(jsonb_build_object('value', value, 'count', count) order by count desc, value)
						from (
							select coalesce(nullif(m.payee, ''), m.description) as value, count(*)::int as count
							from matched m
							group by 1
						) facets
					), '[]'::jsonb) as payees,
					coalesce((
						select jsonb_agg(jsonb_build_object('name', name, 'value', value, 'count', count) order by count desc, name, value)
						from (
							select name, value, count(distinct txn_id)::int as count
							from tag_pairs
							where name is not null and name <> ''
							group by name, value
						) facets
					), '[]'::jsonb) as tags,
					coalesce((
						select jsonb_agg(jsonb_build_object('value', value, 'count', count) order by count desc, value)
						from (
							select case status when '*' then 'cleared' when '!' then 'pending' else 'unmarked' end as value,
								count(*)::int as count
							from matched
							group by 1
						) facets
					), '[]'::jsonb) as statuses,
					coalesce((
						select jsonb_agg(jsonb_build_object('value', value, 'count', count) order by count desc, value)
						from (
							select p.commodity as value, count(distinct m.id)::int as count
							from matched m
							join postings p on p.txn_id = m.id
							where p.commodity <> ''
							group by p.commodity
						) facets
					), '[]'::jsonb) as commodities,
					(select min(date)::text from matched) as date_min,
					(select max(date)::text from matched) as date_max`,
				filters.values
			);
			await client.query('commit');
			return result;
		} catch (error) {
			await client.query('rollback').catch(() => undefined);
			throw error;
		} finally {
			client.release();
		}
	}

	async listAccounts(): Promise<AccountDto[]> {
		const result = await this.#pool.query<{
			name: string;
			parent: string | null;
			depth: number;
			type: AccountType | null;
			declared: boolean;
			first_seen: string | null;
			last_seen: string | null;
		}>(
			`select name, parent, depth, type, declared, first_seen, last_seen
			 from accounts order by name`
		);
		return result.rows.map((row) => ({
			name: row.name,
			parent: row.parent,
			depth: row.depth,
			type: row.type,
			declared: row.declared,
			firstSeen: row.first_seen,
			lastSeen: row.last_seen
		}));
	}

	async getMeta(): Promise<{ payees: string[]; tags: string[]; commodities: string[] }> {
		const [payees, tags, commodities] = await Promise.all([
			this.#pool.query<{ payee: string }>(
				`select distinct payee from transactions
				 where payee is not null and payee <> '' order by payee`
			),
			this.#pool.query<{ tag: string }>(
				`select distinct tag from (
					select value->>0 as tag from transactions, jsonb_array_elements(tags)
					union
					select value->>0 as tag from postings, jsonb_array_elements(tags)
				) all_tags
				where tag is not null and tag <> ''
				order by tag`
			),
			this.#pool.query<{ commodity: string }>(
				`select distinct commodity from postings
				 where commodity <> '' order by commodity`
			)
		]);
		return {
			payees: payees.rows.map((row) => row.payee),
			tags: tags.rows.map((row) => row.tag),
			commodities: commodities.rows.map((row) => row.commodity)
		};
	}

	async listSavedViews(): Promise<SavedView[]> {
		const result = await this.#pool.query<SavedViewRow>(
			`select id, name, query, sort,
				created_at as "createdAt", updated_at as "updatedAt"
			 from saved_views order by created_at asc, id asc`
		);
		return result.rows.map(toSavedView);
	}

	async createSavedView(input: SavedViewInput): Promise<SavedView> {
		const sort = input.sort ?? input.query.sort ?? 'date_desc';
		const query = { ...input.query, sort };
		const result = await this.#pool.query<SavedViewRow>(
			`insert into saved_views (name, query, sort)
			 values ($1, $2::jsonb, $3)
			 returning id, name, query, sort,
				created_at as "createdAt", updated_at as "updatedAt"`,
			[input.name, JSON.stringify(query), sort]
		);
		return toSavedView(result.rows[0]!);
	}

	async updateSavedView(id: string, input: SavedViewUpdate): Promise<SavedView | null> {
		const existing = await this.#pool.query<SavedViewRow>(
			`select id, name, query, sort,
				created_at as "createdAt", updated_at as "updatedAt"
			 from saved_views where id = $1`,
			[id]
		);
		const row = existing.rows[0];
		if (!row) return null;

		const sort = input.sort ?? input.query?.sort ?? (row.sort as TransactionSort);
		const query = input.query ? { ...input.query, sort } : { ...row.query, sort };
		const name = input.name ?? row.name;
		const result = await this.#pool.query<SavedViewRow>(
			`update saved_views
			 set name = $2, query = $3::jsonb, sort = $4, updated_at = now()
			 where id = $1
			 returning id, name, query, sort,
				created_at as "createdAt", updated_at as "updatedAt"`,
			[id, name, JSON.stringify(query), sort]
		);
		return toSavedView(result.rows[0]!);
	}

	async deleteSavedView(id: string): Promise<boolean> {
		const result = await this.#pool.query('delete from saved_views where id = $1', [id]);
		return (result.rowCount ?? 0) > 0;
	}

	async getCounts(): Promise<JournalCounts> {
		if (this.#activeJournalPath) {
			const result = await this.#pool.query<JournalCounts>(
				`select transaction_count as transactions,
				        posting_count as postings,
				        account_count as accounts,
				        file_count as files
				   from journal_state where path = $1`,
				[this.#activeJournalPath]
			);
			return (result.rows[0] ?? {
				transactions: 0,
				postings: 0,
				accounts: 0,
				files: 0
			}) as JournalCounts;
		}
		const result = await this.#pool.query<{
			transactions: number;
			postings: number;
			accounts: number;
			files: number;
		}>(
			`select
				coalesce(max(transaction_count), 0)::int as transactions,
				coalesce(max(posting_count), 0)::int as postings,
				coalesce(max(account_count), 0)::int as accounts,
				coalesce(max(file_count), 0)::int as files
			 from journal_state`
		);
		return (result.rows[0] ?? {
			transactions: 0,
			postings: 0,
			accounts: 0,
			files: 0
		}) as JournalCounts;
	}
}

export function encodeTransactionCursor(sort: TransactionSort, row: TransactionRow): string {
	const value =
		sort === 'amount_asc' || sort === 'amount_desc'
			? (row.amount_sort ?? '0')
			: sort === 'description_asc' || sort === 'description_desc'
				? row.description_sort
				: sort === 'relevance'
					? (row.rank_sort ?? '0')
					: row.date;
	return Buffer.from(JSON.stringify({ s: sort, v: value, id: row.id }), 'utf8').toString(
		'base64url'
	);
}

export function decodeTransactionCursor(
	sort: TransactionSort,
	value: string
): TransactionCursor | null {
	try {
		const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as {
			s?: string;
			v?: string;
			id?: string;
		};
		if (parsed.s !== sort || typeof parsed.v !== 'string' || typeof parsed.id !== 'string') {
			return null;
		}
		return { sort, value: parsed.v, id: parsed.id };
	} catch {
		return null;
	}
}

function toTransactionDto(
	row: TransactionRow,
	options: { freeText: boolean; highlighted: boolean }
): TransactionDto {
	const postings = row.postings.map(toPostingDto);
	const dto: TransactionDto = {
		id: row.id,
		date: row.date,
		date2: row.date2,
		status: statusFromDb(row.status),
		code: row.code,
		description: row.description,
		comment: row.comment,
		payee: row.payee ?? row.description,
		postings,
		source:
			row.source_file !== null && row.source_start !== null && row.source_end !== null
				? { file: row.source_file, start: row.source_start, end: row.source_end }
				: null,
		importBatchId: row.import_batch_id,
		tags: (row.tags ?? []).map(([name, value]) => ({ name, value })),
		previousId: row.previous_id
	};

	if (options.freeText) {
		dto.relevance = Number(row.rank_sort ?? 0);
	}
	if (options.highlighted) {
		dto.highlight =
			parseHeadline(row.description_highlight, 'description') ??
			parseHeadline(row.payee_highlight, 'payee');
	}

	return dto;
}

/**
 * Convert the sentinel-marked ts_headline output into safe segments. The list
 * response never contains HTML for the client to render.
 */
function parseHeadline(
	value: string | null,
	field: 'description' | 'payee'
): SearchHighlight | null {
	if (!value || (!value.includes('\u0001') && !value.includes('\u0002'))) return null;

	const segments: SearchHighlight['segments'] = [];
	let cursor = 0;
	let text = '';

	while (cursor < value.length) {
		const start = value.indexOf('\u0001', cursor);
		if (start === -1) {
			const tail = value.slice(cursor);
			if (tail !== '') segments.push({ text: tail, match: false });
			text += tail;
			break;
		}
		if (start > cursor) {
			const before = value.slice(cursor, start);
			segments.push({ text: before, match: false });
			text += before;
		}
		const end = value.indexOf('\u0002', start + 1);
		if (end === -1) {
			const rest = value.slice(start + 1);
			if (rest !== '') segments.push({ text: rest, match: true });
			text += rest;
			break;
		}
		const matched = value.slice(start + 1, end);
		if (matched !== '') segments.push({ text: matched, match: true });
		text += matched;
		cursor = end + 1;
	}

	if (segments.length === 0) return null;
	return { field, text, segments };
}

function toPostingDto(row: RawPosting): PostingDto {
	return {
		index: row.posting_index,
		account: row.account,
		amount: row.quantity,
		commodity: row.commodity,
		direction: row.quantity.startsWith('-') ? 'credit' : 'debit',
		status: statusFromDb(row.status),
		comment: row.comment,
		tags: (row.tags ?? []).map(([name, value]) => ({ name, value }))
	};
}

function statusFromDb(status: string | null): TransactionStatus {
	if (status === '*') return 'cleared';
	if (status === '!') return 'pending';
	return 'unmarked';
}

function requireSearchPlan(query: TransactionsQuery): TransactionSearchPlan {
	const result = planTransactionSearch(query);
	if (!result.ok) throw new Error(`Invalid transaction query: ${result.error}`);
	return result.plan;
}

function toSavedView(row: SavedViewRow): SavedView {
	return {
		id: row.id,
		name: row.name,
		query: row.query,
		sort: row.sort as TransactionSort,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString()
	};
}

async function insertTransactions(client: PoolClient, rows: TransactionInsertRow[]): Promise<void> {
	await copyRows(
		client,
		`COPY transactions (
			id, fingerprint, ordinal, previous_id, txn_index, date, date2, status, code,
			description, comment, payee, import_batch_id, tags, search_text
		) FROM STDIN WITH (FORMAT csv, NULL '\\N')`,
		rows.map((row) => [
			row.id,
			row.fingerprint,
			String(row.ordinal),
			row.previousId,
			String(row.txnIndex),
			row.date,
			row.date2,
			row.status,
			row.code,
			row.description,
			row.comment,
			row.payee,
			row.importBatchId,
			JSON.stringify(row.tags),
			row.searchText
		])
	);
}

async function insertPostings(client: PoolClient, rows: PostingInsertRow[]): Promise<void> {
	await copyRows(
		client,
		`COPY postings (
			txn_id, posting_index, account, quantity, quantity_num, commodity,
			credit, debit, status, comment, tags
		) FROM STDIN WITH (FORMAT csv, NULL '\\N')`,
		rows.map((row) => [
			row.txnId,
			String(row.postingIndex),
			row.account,
			row.quantity,
			row.quantityNum,
			row.commodity,
			row.credit,
			row.debit,
			row.status,
			row.comment,
			JSON.stringify(row.tags)
		])
	);
}

async function insertAccounts(client: PoolClient, rows: AccountIndexRow[]): Promise<void> {
	const payload = rows.map((row) => ({
		name: row.name,
		parent: row.parent,
		depth: row.depth,
		type: row.type,
		declared: row.declared,
		first_seen: row.firstSeen,
		last_seen: row.lastSeen
	}));

	await client.query(
		`insert into accounts (name, parent, depth, type, declared, first_seen, last_seen)
		select
			x.name, x.parent, x.depth, x.type, x.declared,
			nullif(x.first_seen, '')::date, nullif(x.last_seen, '')::date
		from jsonb_to_recordset($1::jsonb) as x(
			name text, parent text, depth int, type text, declared boolean,
			first_seen text, last_seen text
		)`,
		[JSON.stringify(payload)]
	);
}
