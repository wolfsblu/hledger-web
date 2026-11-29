import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 4173;
const API_PORT = 8099;

export default defineConfig({
	testDir: './e2e',
	fullyParallel: false,
	workers: 1,
	timeout: 40_000,
	expect: { timeout: 10_000 },
	reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: `http://127.0.0.1:${WEB_PORT}`,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		video: 'off'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: [
		{
			command: 'node e2e/fixture-api.mjs',
			url: `http://127.0.0.1:${API_PORT}/__test/health`,
			reuseExistingServer: !process.env.CI,
			timeout: 30_000,
			env: { FIXTURE_API_PORT: String(API_PORT) }
		},
		{
			command: `pnpm exec vite dev --host 127.0.0.1 --port ${WEB_PORT} --strictPort --bypass-lock`,
			url: `http://127.0.0.1:${WEB_PORT}`,
			reuseExistingServer: !process.env.CI,
			timeout: 120_000,
			env: { API_URL: `http://127.0.0.1:${API_PORT}` }
		}
	]
});
