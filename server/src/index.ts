import 'dotenv/config';
import { resolve } from 'node:path';
import pino from 'pino';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { JournalRepository } from './db/repository.js';
import { HledgerAdapter } from './hledger/adapter.js';
import { HledgerInfo } from './hledger/info.js';
import { JournalService } from './journal/service.js';
import { SyncLog } from './journal/sync-log.js';
import { HealthService } from './services/health.js';
import { JournalEvents, JournalNotifyListener } from './services/events.js';

const config = loadConfig();
const logger = pino({ level: config.LOG_LEVEL });
const { pool } = createDatabase(config.DATABASE_URL);

const journalFile = config.HLEDGER_FILE ? resolve(config.HLEDGER_FILE) : undefined;
const hledger = new HledgerAdapter({
	bin: config.HLEDGER_BIN,
	journalFile,
	timeoutMs: config.HLEDGER_TIMEOUT_MS
});
const hledgerInfo = new HledgerInfo({ adapter: hledger });
const repository = new JournalRepository(pool, journalFile);
const events = new JournalEvents();

const notifyListener =
	journalFile && config.JOURNAL_NOTIFY
		? new JournalNotifyListener({
				connectionString: config.DATABASE_URL,
				events,
				logger
			})
		: null;

const journal = journalFile
	? new JournalService({
			journalFile,
			watchDir: config.HLEDGER_WATCH_DIR || undefined,
			pool,
			hledger,
			hledgerInfo,
			repository,
			events,
			syncLog: new SyncLog(config.HLEDGER_WEB_DATA_DIR),
			logger,
			debounceMs: config.JOURNAL_SYNC_DEBOUNCE_MS,
			enrichment: config.JOURNAL_ENRICH,
			notifyListener
		})
	: null;

const health = new HealthService({
	pool,
	hledgerInfo,
	journalFile,
	version: config.APP_VERSION,
	journal
});

const app = await buildApp({
	config,
	health,
	journal,
	repository,
	events,
	hledgerInfo,
	logger: { level: config.LOG_LEVEL }
});

const shutdown = async (signal: string) => {
	app.log.info({ signal }, 'shutting down');
	await journal?.stop();
	await app.close();
	await pool.end();
	process.exit(0);
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
	await app.listen({ host: config.HOST, port: config.PORT });
	if (journal) {
		void journal.start().catch((error) => {
			app.log.error({ err: error }, 'journal service failed to start');
		});
	}
} catch (error) {
	app.log.error(error, 'failed to start API');
	await pool.end();
	process.exit(1);
}
