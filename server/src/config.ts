import { z } from 'zod';

const EnvSchema = z.object({
	NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
	HOST: z.string().min(1).default('127.0.0.1'),
	PORT: z.coerce.number().int().min(1).max(65535).default(8080),
	DATABASE_URL: z.string().min(1),
	HLEDGER_BIN: z.string().min(1).default('hledger'),
	HLEDGER_FILE: z.string().default(''),
	HLEDGER_WATCH_DIR: z.string().optional(),
	HLEDGER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300_000).default(20_000),
	JOURNAL_SYNC_DEBOUNCE_MS: z.coerce.number().int().min(0).max(60_000).default(250),
	JOURNAL_ENRICH: z
		.enum(['true', 'false'])
		.default('true')
		.transform((value) => value === 'true'),
	JOURNAL_NOTIFY: z
		.enum(['true', 'false'])
		.default('true')
		.transform((value) => value === 'true'),
	SYNC_TOKEN: z.string().min(1).optional(),
	HLEDGER_WEB_DATA_DIR: z.string().default('./data'),
	PUBLIC_BASE_URL: z.string().url().default('http://localhost:5173'),
	LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
	APP_VERSION: z.string().default('0.0.0')
});

export type AppConfig = z.infer<typeof EnvSchema>;

export class ConfigError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'ConfigError';
	}
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
	const parsed = EnvSchema.safeParse(env);
	if (!parsed.success) {
		const details = parsed.error.issues
			.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
			.join('; ');
		throw new ConfigError(`Invalid environment configuration: ${details}`);
	}
	return parsed.data;
}
