import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		environment: 'node',
		include: ['src/**/*.test.ts'],
		restoreMocks: true,
		fileParallelism: false,
		globalSetup: ['./src/test/global-setup.ts'],
		testTimeout: 60_000,
		hookTimeout: 60_000
	}
});
