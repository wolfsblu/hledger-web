import { z } from 'zod';
import { JournalHealth } from './journal.js';

export * from './journal.js';

export const HealthState = z.enum(['ok', 'degraded', 'error']);
export type HealthState = z.infer<typeof HealthState>;

export const ComponentHealth = z.object({
	status: HealthState,
	detail: z.string().optional(),
	latencyMs: z.number().nonnegative().optional()
});
export type ComponentHealth = z.infer<typeof ComponentHealth>;

export const HealthResponse = z.object({
	status: HealthState,
	service: z.literal('hledger-web-api'),
	version: z.string(),
	timestamp: z.string(),
	components: z.object({
		database: ComponentHealth,
		hledger: ComponentHealth,
		journal: ComponentHealth
	}),
	journalState: JournalHealth.optional()
});
export type HealthResponse = z.infer<typeof HealthResponse>;

export const WebHealthResponse = z.object({
	status: z.literal('ok'),
	service: z.literal('hledger-web'),
	timestamp: z.string()
});
export type WebHealthResponse = z.infer<typeof WebHealthResponse>;
