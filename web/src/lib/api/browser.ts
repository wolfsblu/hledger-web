import { browser } from '$app/env';
import { createApiClient, type ApiClient } from './client';

/**
 * Browser calls stay same-origin. In development Vite proxies `/api`; in
 * production Caddy routes `/api/*` to the API.
 */
export function browserApi(): ApiClient {
	if (!browser) throw new Error('browserApi() can only be called in the browser');
	return createApiClient({ baseUrl: '' });
}
