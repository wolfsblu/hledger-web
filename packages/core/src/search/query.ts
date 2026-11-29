/**
 * Small, dependency-free parser for the transaction `q` parameter.
 *
 * Grammar (all terms are ANDed; prefix a term with `-` to negate it):
 *
 *   term       := negation? (text | phrase | field)
 *   negation   := '-'
 *   text       := unquoted characters (a `field:` prefix is only special when
 *                 the field name is recognised)
 *   phrase     := '"' escaped characters '"'
 *   field      := account ':' value | amount ':' comparison |
 *                 date ':' date-expression | status ':' status |
 *                 tag ':' tag-expression
 *
 * Date expressions: `YYYY`, `YYYY-MM`, `YYYY-MM-DD`, `A..B` (inclusive, either
 * side may be omitted). Amount comparisons: `>`, `>=`, `<`, `<=` followed by an
 * exact decimal string. Tag expressions: `name` or `name=value`.
 *
 * The parser never builds SQL. The server compiles this AST with bound
 * parameters.
 */

export type SearchAmountOperator = '>' | '>=' | '<' | '<=';
export type SearchStatus = 'cleared' | 'pending' | 'unmarked';

export interface SearchTextTerm {
	value: string;
	phrase: boolean;
	negated: boolean;
}

export interface SearchAccountTerm {
	value: string;
	negated: boolean;
}

export interface SearchAmountTerm {
	operator: SearchAmountOperator;
	value: string;
	negated: boolean;
}

export interface SearchDateTerm {
	/** Inclusive ISO date, or null for an open start. */
	from: string | null;
	/** Inclusive ISO date, or null for an open end. */
	to: string | null;
	negated: boolean;
}

export interface SearchStatusTerm {
	value: SearchStatus;
	negated: boolean;
}

export interface SearchTagTerm {
	name: string;
	/** null means "any value"; an empty string is a distinct value. */
	value: string | null;
	negated: boolean;
}

export interface SearchQuery {
	text: SearchTextTerm[];
	accounts: SearchAccountTerm[];
	amounts: SearchAmountTerm[];
	dates: SearchDateTerm[];
	statuses: SearchStatusTerm[];
	tags: SearchTagTerm[];
}

export interface SearchQueryParseSuccess {
	ok: true;
	query: SearchQuery;
}

export interface SearchQueryParseFailure {
	ok: false;
	error: string;
}

export type SearchQueryParseResult = SearchQueryParseSuccess | SearchQueryParseFailure;

const FIELD_NAMES = new Set(['account', 'amount', 'date', 'status', 'tag']);
const STATUSES = new Set<SearchStatus>(['cleared', 'pending', 'unmarked']);
const AMOUNT_PATTERN = /^(>=|<=|>|<)(-?\d+(?:\.\d+)?)$/;
const DATE_PATTERN = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

export function parseSearchQuery(input: string): SearchQueryParseResult {
	const query: SearchQuery = {
		text: [],
		accounts: [],
		amounts: [],
		dates: [],
		statuses: [],
		tags: []
	};

	let tokens: Token[];
	try {
		tokens = tokenize(input);
	} catch (error) {
		return {
			ok: false,
			error: error instanceof Error ? error.message : String(error)
		};
	}

	for (const token of tokens) {
		if (token.value === '') continue;

		const colon = token.value.indexOf(':');
		if (colon > 0) {
			const field = token.value.slice(0, colon).toLowerCase();
			if (FIELD_NAMES.has(field)) {
				const raw = token.value.slice(colon + 1);
				const error = addField(query, field, raw, token.negated);
				if (error) return { ok: false, error };
				continue;
			}
		}

		query.text.push({
			value: token.value,
			phrase: token.quoted,
			negated: token.negated
		});
	}

	return { ok: true, query };
}

export function isSearchQueryEmpty(query: SearchQuery): boolean {
	return (
		query.text.length === 0 &&
		query.accounts.length === 0 &&
		query.amounts.length === 0 &&
		query.dates.length === 0 &&
		query.statuses.length === 0 &&
		query.tags.length === 0
	);
}

/**
 * Build the argument for `websearch_to_tsquery` from the positive free-text
 * terms. Quoted phrases stay quoted; negated terms are applied separately as
 * `NOT` conditions.
 */
export function freeTextQuery(query: SearchQuery): string | null {
	const terms = query.text.filter((term) => !term.negated);
	if (terms.length === 0) return null;
	return terms
		.map((term) => {
			if (!term.phrase) return term.value;
			return `"${term.value.replaceAll('"', ' ').trim()}"`;
		})
		.join(' ')
		.trim();
}

interface Token {
	value: string;
	quoted: boolean;
	negated: boolean;
}

function tokenize(input: string): Token[] {
	const tokens: Token[] = [];
	let index = 0;

	while (index < input.length) {
		while (index < input.length && isWhitespace(input[index]!)) index += 1;
		if (index >= input.length) break;

		let negated = false;
		if (input[index] === '-' && index + 1 < input.length && !isWhitespace(input[index + 1]!)) {
			negated = true;
			index += 1;
		}

		let value = '';
		let quoted = false;
		let consumed = false;

		while (index < input.length && !isWhitespace(input[index]!)) {
			const character = input[index]!;
			if (character !== '"') {
				value += character;
				index += 1;
				consumed = true;
				continue;
			}

			quoted = true;
			consumed = true;
			index += 1;
			const quoteStart = value.length;
			let closed = false;
			while (index < input.length) {
				const inner = input[index]!;
				if (inner === '\\' && index + 1 < input.length) {
					value += input[index + 1];
					index += 2;
					continue;
				}
				if (inner === '"') {
					closed = true;
					index += 1;
					break;
				}
				value += inner;
				index += 1;
			}
			if (!closed) {
				// Be forgiving: an unmatched quote is data, not a query error. Keep the
				// literal quote and treat the token as free text.
				value = `${value.slice(0, quoteStart)}"${value.slice(quoteStart)}`;
				quoted = false;
			}
		}

		if (!consumed) break;
		tokens.push({ value, quoted, negated });
	}

	return tokens;
}

function addField(query: SearchQuery, field: string, raw: string, negated: boolean): string | null {
	switch (field) {
		case 'account': {
			const value = raw.trim();
			if (value === '') return 'account: requires an account name';
			query.accounts.push({ value, negated });
			return null;
		}
		case 'amount': {
			const match = AMOUNT_PATTERN.exec(raw.trim());
			if (!match?.[1] || match[2] === undefined) {
				return 'amount: expects >=, <=, >, or < followed by an exact decimal';
			}
			query.amounts.push({
				operator: match[1] as SearchAmountOperator,
				value: match[2],
				negated
			});
			return null;
		}
		case 'date': {
			const range = parseDateExpression(raw.trim());
			if (!range) {
				return 'date: expects YYYY, YYYY-MM, YYYY-MM-DD, or an inclusive A..B range';
			}
			query.dates.push({ ...range, negated });
			return null;
		}
		case 'status': {
			const value = raw.trim().toLowerCase() as SearchStatus;
			if (!STATUSES.has(value)) {
				return 'status: expects cleared, pending, or unmarked';
			}
			query.statuses.push({ value, negated });
			return null;
		}
		case 'tag': {
			const equals = raw.indexOf('=');
			const name = (equals === -1 ? raw : raw.slice(0, equals)).trim();
			if (name === '') return 'tag: requires a tag name';
			query.tags.push({
				name,
				value: equals === -1 ? null : raw.slice(equals + 1),
				negated
			});
			return null;
		}
		default:
			return `Unknown field ${field}`;
	}
}

function parseDateExpression(raw: string): { from: string | null; to: string | null } | null {
	if (raw === '') return null;
	const separator = raw.indexOf('..');
	if (separator === -1) return parseDateBound(raw);
	const left = raw.slice(0, separator);
	const right = raw.slice(separator + 2);
	const from = left === '' ? null : (parseDateBound(left)?.from ?? null);
	const to = right === '' ? null : (parseDateBound(right)?.to ?? null);
	if (left !== '' && from === null) return null;
	if (right !== '' && to === null) return null;
	if (from === null && to === null) return null;
	return { from, to };
}

function parseDateBound(raw: string): { from: string; to: string } | null {
	const match = DATE_PATTERN.exec(raw);
	if (!match?.[1]) return null;
	const year = Number(match[1]);
	if (!Number.isInteger(year) || year < 1 || year > 9999) return null;

	if (match[2] === undefined) {
		return { from: `${pad(year, 4)}-01-01`, to: `${pad(year, 4)}-12-31` };
	}

	const month = Number(match[2]);
	if (!Number.isInteger(month) || month < 1 || month > 12) return null;
	const yearMonth = `${pad(year, 4)}-${pad(month, 2)}`;

	if (match[3] === undefined) {
		const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
		return { from: `${yearMonth}-01`, to: `${yearMonth}-${pad(lastDay, 2)}` };
	}

	const day = Number(match[3]);
	const date = new Date(Date.UTC(year, month - 1, day));
	if (
		!Number.isInteger(day) ||
		day < 1 ||
		date.getUTCFullYear() !== year ||
		date.getUTCMonth() !== month - 1 ||
		date.getUTCDate() !== day
	) {
		return null;
	}
	const iso = `${yearMonth}-${pad(day, 2)}`;
	return { from: iso, to: iso };
}

function pad(value: number, length: number): string {
	return String(value).padStart(length, '0');
}

function isWhitespace(value: string): boolean {
	return value === ' ' || value === '\t' || value === '\n' || value === '\r';
}
