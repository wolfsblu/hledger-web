import type { TransactionSort, TransactionsQuery } from '@hledger-web/contracts';
import {
	freeTextQuery,
	parseSearchQuery,
	type SearchQuery,
	type SearchTagTerm
} from '@hledger-web/core';

export interface TransactionSearchPlan {
	search: SearchQuery;
	/** Combined positive free-text query, or null when there is no free text. */
	freeText: string | null;
	sort: TransactionSort;
}

export type TransactionSearchPlanResult =
	{ ok: true; plan: TransactionSearchPlan } | { ok: false; error: string };

/**
 * Parse `q` once per request and resolve the effective sort. Dedicated query
 * parameters are not overridden: they are ANDed with structured `q` terms.
 * `q` is the shared filter language for transactions and facets.
 */
export function planTransactionSearch(query: TransactionsQuery): TransactionSearchPlanResult {
	if (!query.q) {
		return {
			ok: true,
			plan: {
				search: emptySearchQuery(),
				freeText: null,
				sort: query.sort ?? 'date_desc'
			}
		};
	}

	const parsed = parseSearchQuery(query.q);
	if (!parsed.ok) {
		return { ok: false, error: parsed.error };
	}

	const freeText = freeTextQuery(parsed.query);
	return {
		ok: true,
		plan: {
			search: parsed.query,
			freeText,
			sort: query.sort ?? (freeText ? 'relevance' : 'date_desc')
		}
	};
}

export function emptySearchQuery(): SearchQuery {
	return {
		text: [],
		accounts: [],
		amounts: [],
		dates: [],
		statuses: [],
		tags: []
	};
}

export function escapeLike(value: string): string {
	return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

/**
 * Add every filter to the builder and return the parameter index for the
 * positive free-text tsquery (used for ranking and headlines), if any.
 */
export function addTransactionFilters(
	filters: FilterBuilder,
	query: TransactionsQuery,
	search: SearchQuery
): number | null {
	if (query.from) filters.and('t.date >= $%::date', [query.from]);
	if (query.to) filters.and('t.date <= $%::date', [query.to]);

	if (query.account) {
		filters.and(postingAccountCondition(filters, query.account), []);
	}

	if (query.status) {
		filters.and(statusCondition(filters, query.status), []);
	}

	if (query.minAmount !== undefined || query.maxAmount !== undefined) {
		const postings: string[] = [];
		if (query.commodity) {
			const commodity = filters.addParameter(query.commodity);
			postings.push(`p.commodity = $${commodity}`);
		}
		if (query.minAmount !== undefined) {
			const min = filters.addParameter(query.minAmount);
			postings.push(`p.quantity_num >= $${min}::numeric`);
		}
		if (query.maxAmount !== undefined) {
			const max = filters.addParameter(query.maxAmount);
			postings.push(`p.quantity_num <= $${max}::numeric`);
		}
		filters.and(
			`exists (select 1 from postings p where p.txn_id = t.id and ${postings.join(' and ')})`,
			[]
		);
	} else if (query.commodity) {
		const commodity = filters.addParameter(query.commodity);
		filters.and(
			`exists (select 1 from postings p where p.txn_id = t.id and p.commodity = $${commodity})`,
			[]
		);
	}

	for (const term of search.accounts) {
		filters.and(negate(postingAccountCondition(filters, term.value), term.negated), []);
	}

	for (const term of search.amounts) {
		const value = filters.addParameter(term.value);
		const condition = `exists (
			select 1 from postings p
			where p.txn_id = t.id and p.quantity_num ${term.operator} $${value}::numeric
		)`;
		filters.and(negate(condition, term.negated), []);
	}

	for (const term of search.dates) {
		const parts: string[] = [];
		if (term.from) {
			const from = filters.addParameter(term.from);
			parts.push(`t.date >= $${from}::date`);
		}
		if (term.to) {
			const to = filters.addParameter(term.to);
			parts.push(`t.date <= $${to}::date`);
		}
		if (parts.length > 0) {
			filters.and(negate(`(${parts.join(' and ')})`, term.negated), []);
		}
	}

	for (const term of search.statuses) {
		filters.and(negate(statusCondition(filters, term.value), term.negated), []);
	}

	for (const term of search.tags) {
		filters.and(tagCondition(filters, term), []);
	}

	const positiveText = search.text.filter((term) => !term.negated);
	let freeTextParameter: number | null = null;
	if (positiveText.length > 0) {
		const tsQuery = freeTextQuery(search) ?? '';
		freeTextParameter = filters.addParameter(tsQuery);
		const branches: string[] = [
			`select ct.id from transactions ct where ct.search @@ websearch_to_tsquery('simple', $${freeTextParameter})`
		];

		for (const term of positiveText) {
			const pattern = filters.addParameter(`%${escapeLike(term.value)}%`);
			branches.push(
				`select ct.id from transactions ct where ct.description ilike $${pattern} escape '\\'`,
				`select ct.id from transactions ct where ct.payee ilike $${pattern} escape '\\'`,
				`select ct.id from transactions ct where ct.comment ilike $${pattern} escape '\\'`
			);
			// Trigram candidate generation is typo tolerance for merchant-like
			// words. Very short terms produce too much noise.
			if (!term.phrase && term.value.length >= 4) {
				const literal = filters.addParameter(term.value);
				branches.push(
					`select ct.id from transactions ct where ct.description % $${literal}`,
					`select ct.id from transactions ct where ct.payee % $${literal}`
				);
			}
		}

		// A UNION of index-friendly candidate scans is substantially faster than a
		// single OR over GIN and trigram predicates: Postgres otherwise falls back
		// to a sequential scan and evaluates trigram similarity for every row.
		filters.and(`t.id in (${branches.join(' union ')})`, []);
	}

	for (const term of search.text.filter((entry) => entry.negated)) {
		const tsQuery = term.phrase ? `"${term.value.replaceAll('"', ' ').trim()}"` : term.value;
		const literal = filters.addParameter(tsQuery);
		const pattern = filters.addParameter(`%${escapeLike(term.value)}%`);
		const branches = [
			`select ct.id from transactions ct where ct.search @@ websearch_to_tsquery('simple', $${literal})`,
			`select ct.id from transactions ct where ct.description ilike $${pattern} escape '\\'`,
			`select ct.id from transactions ct where ct.payee ilike $${pattern} escape '\\'`,
			`select ct.id from transactions ct where ct.comment ilike $${pattern} escape '\\'`
		];
		filters.and(`t.id not in (${branches.join(' union ')})`, []);
	}

	return freeTextParameter;
}

export function orderClause(sort: TransactionSort, rankSql: string): string {
	switch (sort) {
		case 'date_asc':
			return 't.date asc, t.id asc';
		case 'amount_desc':
			return `coalesce((select max(abs(p.quantity_num)) from postings p where p.txn_id = t.id), 0) desc, t.id desc`;
		case 'amount_asc':
			return `coalesce((select max(abs(p.quantity_num)) from postings p where p.txn_id = t.id), 0) asc, t.id asc`;
		case 'description_asc':
			return 'description_sort asc, t.id asc';
		case 'description_desc':
			return 'description_sort desc, t.id desc';
		case 'relevance':
			return `${rankSql} desc, t.id desc`;
		default:
			return 't.date desc, t.id desc';
	}
}

export function pageOrderClause(sort: TransactionSort): string {
	switch (sort) {
		case 'date_asc':
			return 'page.date asc, page.id asc';
		case 'amount_desc':
			return 'page.amount_sort::numeric desc, page.id desc';
		case 'amount_asc':
			return 'page.amount_sort::numeric asc, page.id asc';
		case 'description_asc':
			return 'page.description_sort asc, page.id asc';
		case 'description_desc':
			return 'page.description_sort desc, page.id desc';
		case 'relevance':
			return 'page.rank_sort desc, page.id desc';
		default:
			return 'page.date desc, page.id desc';
	}
}

export function cursorCondition(
	sort: TransactionSort,
	rankSql: string,
	valueParameter: number,
	idParameter: number
): string {
	switch (sort) {
		case 'date_asc':
			return `(t.date, t.id) > ($${valueParameter}::date, $${idParameter})`;
		case 'amount_desc':
			return `(coalesce((select max(abs(p.quantity_num)) from postings p where p.txn_id = t.id), 0), t.id) < ($${valueParameter}::numeric, $${idParameter})`;
		case 'amount_asc':
			return `(coalesce((select max(abs(p.quantity_num)) from postings p where p.txn_id = t.id), 0), t.id) > ($${valueParameter}::numeric, $${idParameter})`;
		case 'description_asc':
			return `(lower(t.description), t.id) > ($${valueParameter}, $${idParameter})`;
		case 'description_desc':
			return `(lower(t.description), t.id) < ($${valueParameter}, $${idParameter})`;
		case 'relevance':
			return `(${rankSql}, t.id) < ($${valueParameter}::numeric, $${idParameter})`;
		default:
			return `(t.date, t.id) < ($${valueParameter}::date, $${idParameter})`;
	}
}

export function rankExpression(freeTextParameter: number | null): string {
	if (freeTextParameter === null) return '0::numeric';
	// ts_rank is materially cheaper than ts_rank_cd on wide OR candidate sets and
	// still gives a useful relevance order. Normalisation 32 favours denser
	// matches in shorter documents.
	return `ts_rank(t.search, websearch_to_tsquery('simple', $${freeTextParameter}), 32)::numeric`;
}

function postingAccountCondition(filters: FilterBuilder, account: string): string {
	const exact = filters.addParameter(account);
	const prefix = filters.addParameter(`${escapeLike(account)}:%`);
	return `exists (
		select 1 from postings p
		where p.txn_id = t.id
			and (p.account = $${exact} or p.account like $${prefix} escape '\\')
	)`;
}

function statusCondition(filters: FilterBuilder, status: string): string {
	if (status === 'unmarked') return 't.status is null';
	const parameter = filters.addParameter(status === 'cleared' ? '*' : '!');
	return `t.status = $${parameter}`;
}

function tagCondition(filters: FilterBuilder, term: SearchTagTerm): string {
	const containment =
		term.value === null ? JSON.stringify([[term.name]]) : JSON.stringify([[term.name, term.value]]);
	const parameter = filters.addParameter(containment);
	const condition = `t.id in (
		select ct.id from transactions ct where ct.tags @> $${parameter}::jsonb
		union
		select p.txn_id from postings p where p.tags @> $${parameter}::jsonb
	)`;
	return negate(condition, term.negated);
}

function negate(condition: string, negated: boolean): string {
	return negated ? `not (${condition})` : condition;
}

export class FilterBuilder {
	#conditions: string[] = [];
	#values: unknown[] = [];
	#next = 1;

	get values(): unknown[] {
		return this.#values;
	}

	clone(): FilterBuilder {
		const copy = new FilterBuilder();
		copy.#conditions = [...this.#conditions];
		copy.#values = [...this.#values];
		copy.#next = this.#next;
		return copy;
	}

	addParameter(value: unknown): number {
		const index = this.#next;
		this.#values.push(value);
		this.#next += 1;
		return index;
	}

	/**
	 * Add a condition. `$%` placeholders are expanded in order with values from
	 * `values`; `$n` placeholders refer to already-added parameters. Conditions
	 * that only use pre-added parameters pass an empty values array.
	 */
	and(sql: string, values: unknown[]): void {
		let index = 0;
		const expanded = sql.replace(/\$%/g, () => {
			const value = values[index];
			index += 1;
			const parameter = this.addParameter(value);
			return `$${parameter}`;
		});
		if (expanded.trim() !== '') this.#conditions.push(expanded);
	}

	whereClause(): string {
		return this.#conditions.length === 0 ? '' : `where ${this.#conditions.join(' and ')}`;
	}
}
