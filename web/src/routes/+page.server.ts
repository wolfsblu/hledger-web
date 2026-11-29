import { API_URL } from '$app/env/private';
import type { HealthResponse } from '@hledger-web/contracts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => {
	try {
		const response = await fetch(`${API_URL}/health`, {
			signal: AbortSignal.timeout(3_000)
		});

		if (!response.ok) {
			throw new Error(`API returned HTTP ${response.status}`);
		}

		const health = (await response.json()) as HealthResponse;
		return { apiUrl: API_URL, health, error: null };
	} catch (error) {
		return {
			apiUrl: API_URL,
			health: null,
			error: error instanceof Error ? error.message : 'API is unavailable'
		};
	}
};
