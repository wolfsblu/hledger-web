import { describe, expect, it, vi } from 'vitest';
import type { SavedView, TransactionsPage } from '@hledger-web/contracts';
import { ApiError, createApiClient } from './client.js';

const page: TransactionsPage = {
	items: [],
	nextCursor: null,
	total: 0,
	generation: 4,
	sort: 'date_desc'
};

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});
}

describe('createApiClient', () => {
	it('uses the configured base URL and parses contract-valid JSON', async () => {
		const fetchMock = vi.fn().mockResolvedValue(jsonResponse(page));
		const client = createApiClient({
			baseUrl: 'http://127.0.0.1:8080',
			fetch: fetchMock as unknown as typeof fetch
		});

		const result = await client.listTransactions({
			limit: 100,
			q: 'coffee & tea',
			sort: 'relevance'
		});

		expect(result).toEqual(page);
		const [url, init] = fetchMock.mock.calls[0]!;
		expect(String(url)).toContain('http://127.0.0.1:8080/api/v1/transactions?');
		expect(String(url)).toContain('q=coffee+%26+tea');
		expect((init as RequestInit).headers).toMatchObject({ accept: 'application/json' });
	});

	it('stays same-origin for browser calls', async () => {
		const fetchMock = vi.fn().mockResolvedValue(jsonResponse(page));
		const client = createApiClient({ fetch: fetchMock as unknown as typeof fetch });
		await client.listTransactions({ limit: 50 });
		expect(fetchMock.mock.calls[0]![0]).toBe('/api/v1/transactions?limit=50');
	});

	it('throws a typed error with the API message', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValue(
				jsonResponse({ error: 'invalid_query', message: 'Invalid search query: amount:abc' }, 400)
			);
		const client = createApiClient({ fetch: fetchMock as unknown as typeof fetch });

		await expect(client.getFacets({ limit: 1, q: 'amount:abc' })).rejects.toMatchObject({
			name: 'ApiError',
			status: 400,
			message: 'Invalid search query: amount:abc'
		} satisfies Partial<ApiError>);
	});

	it('rejects contract-invalid responses instead of trusting them', async () => {
		const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ items: 'nope' }));
		const client = createApiClient({ fetch: fetchMock as unknown as typeof fetch });
		await expect(client.listSavedViews()).rejects.toMatchObject({
			status: 502,
			message: 'The API returned a response that does not match the contract'
		});
	});

	it('serializes saved-view mutations and accepts 204 deletes', async () => {
		const saved: SavedView = {
			id: '00000000-0000-4000-8000-000000000001',
			name: 'Coffee',
			query: { limit: 50, q: 'coffee' },
			sort: 'relevance',
			createdAt: '2026-11-29T10:00:00.000Z',
			updatedAt: '2026-11-29T10:00:00.000Z'
		};
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse(saved, 201))
			.mockResolvedValueOnce(new Response(null, { status: 204 }));
		const client = createApiClient({ fetch: fetchMock as unknown as typeof fetch });

		await expect(
			client.createSavedView({
				name: 'Coffee',
				query: { limit: 50, q: 'coffee' },
				sort: 'relevance'
			})
		).resolves.toEqual(saved);
		const [, init] = fetchMock.mock.calls[0]!;
		expect(init).toMatchObject({ method: 'POST' });
		expect(JSON.parse(String((init as RequestInit).body))).toMatchObject({ name: 'Coffee' });

		await expect(client.deleteSavedView(saved.id)).resolves.toBeUndefined();
		const [deleteUrl, deleteInit] = fetchMock.mock.calls[1]!;
		expect(deleteUrl).toBe(`/api/v1/saved-views/${saved.id}`);
		expect(deleteInit).toMatchObject({ method: 'DELETE' });
	});
});
