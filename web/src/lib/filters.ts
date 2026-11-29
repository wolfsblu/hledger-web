import {
	SavedViewInput,
	TransactionSort,
	TransactionStatus,
	TransactionsQuery,
	type SavedView,
	type TransactionSort as TransactionSortValue,
	type TransactionStatus as TransactionStatusValue,
	type TransactionsQuery as TransactionsQueryValue
} from '@hledger-web/contracts';

/** Rows loaded per keyset page (server initial page and browser "load more"). */
export const PAGE_SIZE = 100;

export const FILTER_KEYS = [
	'from',
	'to',
	'account',
	'q',
	'status',
	'minAmount',
	'maxAmount',
	'commodity',
	'sort',
	'cursor'
] as const;

export type FilterKey = (typeof FILTER_KEYS)[number];

export interface Filters {
	from?: string;
	to?: string;
	account?: string;
	q?: string;
	status?: TransactionStatusValue;
	minAmount?: string;
	maxAmount?: string;
	commodity?: string;
	sort?: TransactionSortValue;
	cursor?: string;
}

export type FilterParseResult = { ok: true; filters: Filters } | { ok: false; message: string };

const UrlFilterSchema = TransactionsQuery.omit({ limit: true });

/**
 * Parse only the documented filter parameters. Unknown parameters are ignored,
 * so a stray analytics or UI parameter can never change the query.
 */
export function parseFilters(searchParams: {
	get: (key: string) => string | null;
}): FilterParseResult {
	const raw: Record<string, string> = {};
	for (const key of FILTER_KEYS) {
		const value = searchParams.get(key);
		if (value !== null && value !== '') raw[key] = value;
	}

	const parsed = UrlFilterSchema.safeParse(raw);
	if (!parsed.success) {
		const first = parsed.error.issues[0];
		const field = first?.path.join('.') || 'filter';
		return { ok: false, message: first ? `${field}: ${first.message}` : 'Invalid filter values' };
	}
	return { ok: true, filters: parsed.data as Filters };
}

export function toApiQuery(filters: Filters, limit: number): TransactionsQueryValue {
	const query: TransactionsQueryValue = { limit };
	if (filters.from) query.from = filters.from;
	if (filters.to) query.to = filters.to;
	if (filters.account) query.account = filters.account;
	if (filters.q) query.q = filters.q;
	if (filters.status) query.status = filters.status;
	if (filters.minAmount) query.minAmount = filters.minAmount;
	if (filters.maxAmount) query.maxAmount = filters.maxAmount;
	if (filters.commodity) query.commodity = filters.commodity;
	if (filters.sort) query.sort = filters.sort;
	if (filters.cursor) query.cursor = filters.cursor;
	return query;
}

export function toFacetQuery(filters: Filters): TransactionsQueryValue {
	const query = toApiQuery({ ...filters, cursor: undefined, sort: undefined }, 1);
	return query;
}

export function toSearchParams(filters: Filters): URLSearchParams {
	const params = new URLSearchParams();
	for (const key of FILTER_KEYS) {
		const value = filters[key];
		if (value !== undefined && value !== '') params.set(key, value);
	}
	return params;
}

export function buildTransactionsUrl(path: string, filters: Filters): string {
	const params = toSearchParams(filters);
	const query = params.toString();
	return query ? `${path}?${query}` : path;
}

export function filtersKey(filters: Filters): string {
	return toSearchParams(filters).toString();
}

/** Query string (without `?`) for the `/transactions` route. */
export function transactionsQuery(filters: Filters): string {
	return toSearchParams(filters).toString();
}

export function hasActiveFilters(filters: Filters): boolean {
	return (
		Boolean(filters.from) ||
		Boolean(filters.to) ||
		Boolean(filters.account) ||
		Boolean(filters.q) ||
		Boolean(filters.status) ||
		Boolean(filters.minAmount) ||
		Boolean(filters.maxAmount) ||
		Boolean(filters.commodity)
	);
}

export interface FilterChip {
	id: string;
	label: string;
	value?: string;
	patch: Partial<Filters>;
}

export function filterChips(filters: Filters): FilterChip[] {
	const chips: FilterChip[] = [];

	if (filters.from || filters.to) {
		const from = filters.from ?? '…';
		const to = filters.to ?? '…';
		chips.push({
			id: 'date',
			label: 'Date',
			value: `${from} → ${to}`,
			patch: { from: undefined, to: undefined }
		});
	}
	if (filters.account) {
		chips.push({
			id: 'account',
			label: 'Account',
			value: filters.account,
			patch: { account: undefined }
		});
	}
	if (filters.q) {
		chips.push({ id: 'q', label: 'Search', value: filters.q, patch: { q: undefined } });
	}
	if (filters.status) {
		chips.push({
			id: 'status',
			label: 'Status',
			value: filters.status,
			patch: { status: undefined }
		});
	}
	if (filters.minAmount || filters.maxAmount) {
		const value =
			filters.minAmount && filters.maxAmount
				? `${filters.minAmount} – ${filters.maxAmount}`
				: filters.minAmount
					? `≥ ${filters.minAmount}`
					: `≤ ${filters.maxAmount}`;
		chips.push({
			id: 'amount',
			label: 'Amount',
			value,
			patch: { minAmount: undefined, maxAmount: undefined }
		});
	}
	if (filters.commodity) {
		chips.push({
			id: 'commodity',
			label: 'Commodity',
			value: filters.commodity,
			patch: { commodity: undefined }
		});
	}

	return chips;
}

export const SORT_OPTIONS: ReadonlyArray<{ value: TransactionSortValue; label: string }> = [
	{ value: 'date_desc', label: 'Newest first' },
	{ value: 'date_asc', label: 'Oldest first' },
	{ value: 'amount_desc', label: 'Largest amount' },
	{ value: 'amount_asc', label: 'Smallest amount' },
	{ value: 'description_asc', label: 'Description A–Z' },
	{ value: 'description_desc', label: 'Description Z–A' },
	{ value: 'relevance', label: 'Relevance' }
];

export const STATUS_OPTIONS: ReadonlyArray<{ value: TransactionStatusValue; label: string }> = [
	{ value: TransactionStatus.enum.cleared, label: 'Cleared' },
	{ value: TransactionStatus.enum.pending, label: 'Pending' },
	{ value: TransactionStatus.enum.unmarked, label: 'Unmarked' }
];

export function sortLabel(sort: TransactionSortValue | undefined): string {
	return SORT_OPTIONS.find((option) => option.value === sort)?.label ?? 'Default';
}

export function savedViewToFilters(view: SavedView): Filters {
	const query = view.query;
	return {
		from: query.from,
		to: query.to,
		account: query.account,
		q: query.q,
		status: query.status,
		minAmount: query.minAmount,
		maxAmount: query.maxAmount,
		commodity: query.commodity,
		sort: query.sort ?? view.sort
	};
}

export function buildSavedViewInput(name: string, filters: Filters): SavedViewInput {
	const query = toApiQuery(filters, 50);
	delete query.cursor;
	return SavedViewInput.parse({ name, query, sort: filters.sort ?? query.sort ?? 'date_desc' });
}

export function savedViewHref(path: string, view: SavedView): string {
	return buildTransactionsUrl(path, savedViewToFilters(view));
}

export function suggestedViewName(filters: Filters): string {
	const parts: string[] = [];
	if (filters.q) parts.push(`“${filters.q}”`);
	if (filters.account) {
		const segments = filters.account.split(':');
		parts.push(segments[segments.length - 1] ?? filters.account);
	}
	if (filters.from || filters.to) parts.push(`${filters.from ?? '…'} → ${filters.to ?? '…'}`);
	if (filters.status) parts.push(filters.status);
	if (filters.minAmount || filters.maxAmount) {
		parts.push(`${filters.minAmount ?? '…'}–${filters.maxAmount ?? '…'}`);
	}
	if (filters.commodity) parts.push(filters.commodity);
	return parts.join(' · ') || 'All transactions';
}

export const TRANSACTION_SORTS = TransactionSort.options;
