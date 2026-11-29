import 'dotenv/config';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { HledgerAdapter } from './hledger/adapter.js';
import { HealthService } from './services/health.js';

const config = loadConfig();
const { pool } = createDatabase(config.DATABASE_URL);

const hledger = new HledgerAdapter({
	bin: config.HLEDGER_BIN,
	journalFile: config.HLEDGER_FILE || undefined
});

const health = new HealthService({
	pool,
	hledger,
	journalFile: config.HLEDGER_FILE || undefined,
	version: config.APP_VERSION
});

const app = await buildApp({ config, health });

const shutdown = async (signal: string) => {
	app.log.info({ signal }, 'shutting down');
	await app.close();
	await pool.end();
	process.exit(0);
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
	await app.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
	app.log.error(error, 'failed to start API');
	await pool.end();
	process.exit(1);
}
