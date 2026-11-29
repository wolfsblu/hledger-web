/**
 * Warm UI benchmark for filter/search updates.
 *
 * Prerequisites (two terminals):
 *   1. node web/e2e/fixture-api.mjs
 *   2. API_URL=http://127.0.0.1:8099 pnpm --filter @hledger-web/web dev -- --host 127.0.0.1 --port 4173
 *
 * Then run: pnpm --filter @hledger-web/web bench:ui
 *
 * The fixture is seeded with 10k transactions. The measurement is from filling
 * the search box (including the 50 ms debounce) until SvelteKit has navigated
 * and the new total is on screen. It excludes dev-server cold start.
 */
import { chromium } from '@playwright/test';

const API = process.env.PERF_API_URL ?? 'http://127.0.0.1:8099';
const WEB = process.env.PERF_WEB_URL ?? 'http://127.0.0.1:4173';
const COUNT = Number(process.env.PERF_ROWS ?? 10000);
const RUNS = Number(process.env.PERF_RUNS ?? 16);

await fetch(`${API}/__test/seed?count=${COUNT}`, { method: 'POST' });
const terms = ['coffee', 'amazon', 'starbucks', 'groceries'];
const expected = {};
for (const term of terms) {
	const page = await (await fetch(`${API}/api/v1/transactions?q=${term}&limit=1`)).json();
	expected[term] = page.total;
}

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${WEB}/transactions`);
await page.waitForFunction(() => document.querySelector('[data-hydrated="true"]'));

const durations = [];
for (let index = 0; index < RUNS; index += 1) {
	const term = terms[index % terms.length];
	const start = performance.now();
	await page.getByTestId('search-input').fill(term);
	await page.waitForFunction(
		({ term, total }) =>
			window.location.search.includes(`q=${term}`) &&
			document.querySelector('[data-testid="result-total"]')?.textContent ===
				Number(total).toLocaleString('en-US'),
		{ term, total: expected[term] }
	);
	durations.push(performance.now() - start);
}
durations.sort((a, b) => a - b);
const p50 = durations[Math.floor(durations.length * 0.5)];
const p95 = durations[Math.min(durations.length - 1, Math.ceil(durations.length * 0.95) - 1)];
console.log(
	JSON.stringify({
		rows: COUNT,
		runs: RUNS,
		durations: durations.map((value) => Math.round(value)),
		p50: Math.round(p50),
		p95: Math.round(p95)
	})
);
await browser.close();
