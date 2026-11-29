import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * SvelteKit 3 explicit environment definitions. Private values are imported from
 * `$app/env/private` and never bundled into the browser.
 */
export const variables = defineEnvVars({
	API_URL: {
		schema: (value) => value || 'http://127.0.0.1:8080'
	}
});
