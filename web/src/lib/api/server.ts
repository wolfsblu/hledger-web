import { API_URL } from '$app/env/private';
import { createApiClient, type ApiClient } from './client';

/** Server-side client. The browser never sees `API_URL`. */
export function serverApi(fetchImpl: typeof fetch): ApiClient {
	return createApiClient({ baseUrl: API_URL, fetch: fetchImpl });
}
