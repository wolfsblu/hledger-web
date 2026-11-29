import {
	AccountTreeResponse,
	FacetsResponse,
	JournalStatus,
	MetaResponse,
	SavedView,
	SavedViewsResponse,
	Transaction,
	TransactionsPage
} from '@hledger-web/contracts';
import type { SavedViewInput, SavedViewUpdate, TransactionsQuery } from '@hledger-web/contracts';

export class ApiError extends Error {
	readonly status: number;
	readonly issues?: unknown;

	constructor(status: number, message: string, issues?: unknown) {
		super(message);
		this.name = 'ApiError';
		this.status = status;
		this.issues = issues;
	}
}

export interface ApiClientOptions {
	/** `''` for same-origin browser calls, or the internal API origin on the server. */
	baseUrl?: string;
	fetch?: typeof fetch;
}

export interface ApiClient {
	listTransactions(query: TransactionsQuery, init?: RequestInit): Promise<TransactionsPage>;
	getTransaction(id: string, init?: RequestInit): Promise<Transaction>;
	getFacets(query: TransactionsQuery, init?: RequestInit): Promise<FacetsResponse>;
	getJournalStatus(init?: RequestInit): Promise<JournalStatus>;
	listSavedViews(init?: RequestInit): Promise<SavedViewsResponse>;
	createSavedView(input: SavedViewInput, init?: RequestInit): Promise<SavedView>;
	updateSavedView(id: string, input: SavedViewUpdate, init?: RequestInit): Promise<SavedView>;
	deleteSavedView(id: string, init?: RequestInit): Promise<void>;
	getAccountTree(init?: RequestInit): Promise<AccountTreeResponse>;
	getMeta(init?: RequestInit): Promise<MetaResponse>;
}

export function queryToSearchParams(query: Partial<TransactionsQuery>): URLSearchParams {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(query)) {
		if (value === undefined || value === null || value === '') continue;
		params.set(key, String(value));
	}
	return params;
}

function joinUrl(baseUrl: string, path: string): string {
	if (!baseUrl) return path;
	return `${baseUrl.replace(/\/$/, '')}${path}`;
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
	const baseUrl = options.baseUrl ?? '';
	const request = options.fetch ?? globalThis.fetch;

	type Parser<T> = {
		safeParse: (value: unknown) => { success: true; data: T } | { success: false; error?: unknown };
	};

	async function call<T>(path: string, schema: Parser<T>, init: RequestInit = {}): Promise<T> {
		const response = await request(joinUrl(baseUrl, path), {
			...init,
			headers: {
				accept: 'application/json',
				...(init.body ? { 'content-type': 'application/json' } : {}),
				...init.headers
			}
		});

		if (!response.ok) {
			let message = `API request failed with HTTP ${response.status}`;
			let issues: unknown;
			try {
				const body = (await response.json()) as { message?: unknown; issues?: unknown };
				if (typeof body.message === 'string') message = body.message;
				issues = body.issues;
			} catch {
				// The status code still carries the useful information.
			}
			throw new ApiError(response.status, message, issues);
		}

		if (response.status === 204) {
			return undefined as T;
		}

		const body = (await response.json()) as unknown;
		const parsed = schema.safeParse(body);
		if (!parsed.success) {
			throw new ApiError(502, 'The API returned a response that does not match the contract');
		}
		return parsed.data;
	}

	return {
		listTransactions(query, init) {
			const params = queryToSearchParams(query);
			return call(`/api/v1/transactions?${params.toString()}`, TransactionsPage, init);
		},
		getTransaction(id, init) {
			return call(`/api/v1/transactions/${encodeURIComponent(id)}`, Transaction, init);
		},
		getFacets(query, init) {
			const params = queryToSearchParams(query);
			return call(`/api/v1/search/facets?${params.toString()}`, FacetsResponse, init);
		},
		getJournalStatus(init) {
			return call('/api/v1/journal/status', JournalStatus, init);
		},
		listSavedViews(init) {
			return call('/api/v1/saved-views', SavedViewsResponse, init);
		},
		createSavedView(input, init) {
			return call('/api/v1/saved-views', SavedView, {
				...init,
				method: 'POST',
				body: JSON.stringify(input)
			});
		},
		updateSavedView(id, input, init) {
			return call(`/api/v1/saved-views/${encodeURIComponent(id)}`, SavedView, {
				...init,
				method: 'PATCH',
				body: JSON.stringify(input)
			});
		},
		async deleteSavedView(id, init) {
			const response = await request(
				joinUrl(baseUrl, `/api/v1/saved-views/${encodeURIComponent(id)}`),
				{
					...init,
					method: 'DELETE'
				}
			);
			if (!response.ok && response.status !== 404) {
				throw new ApiError(
					response.status,
					`Could not delete the saved view (HTTP ${response.status})`
				);
			}
		},
		getAccountTree(init) {
			return call('/api/v1/accounts/tree', AccountTreeResponse, init);
		},
		getMeta(init) {
			return call('/api/v1/meta', MetaResponse, init);
		}
	};
}
