import Fastify, {
	type FastifyError,
	type FastifyInstance,
	type FastifyReply,
	type FastifyRequest,
	type FastifyServerOptions
} from 'fastify';
import helmet from '@fastify/helmet';
import type { AppConfig } from './config.js';
import type { HealthService } from './services/health.js';
import type { JournalService } from './journal/service.js';
import type { JournalRepository } from './db/repository.js';
import type { JournalEvents } from './services/events.js';
import type { HledgerInfo } from './hledger/info.js';
import { registerJournalRoutes } from './routes/journal.js';
import { registerTransactionRoutes } from './routes/transactions.js';
import { registerSearchRoutes } from './routes/search.js';
import { registerSavedViewRoutes } from './routes/saved-views.js';
import { registerAccountRoutes } from './routes/accounts.js';
import { registerMetaRoutes } from './routes/meta.js';
import { registerEventRoutes } from './routes/events.js';

export interface AppDependencies {
	config: AppConfig;
	health: HealthService;
	journal?: JournalService | null;
	repository?: JournalRepository | null;
	events?: JournalEvents | null;
	hledgerInfo?: HledgerInfo | null;
	logger?: FastifyServerOptions['logger'];
}

export async function buildApp(dependencies: AppDependencies): Promise<FastifyInstance> {
	const { config, health } = dependencies;
	const journal = dependencies.journal ?? null;
	const repository = dependencies.repository ?? null;
	const events = dependencies.events ?? null;
	const hledgerInfo = dependencies.hledgerInfo ?? null;

	const app = Fastify({
		logger: dependencies.logger ?? { level: config.LOG_LEVEL },
		trustProxy: false
	});

	await app.register(helmet, {
		contentSecurityPolicy: false,
		crossOriginResourcePolicy: { policy: 'same-origin' }
	});

	const healthHandler = async (_request: FastifyRequest, reply: FastifyReply) => {
		const result = await health.check();
		return reply.code(result.status === 'error' ? 503 : 200).send(result);
	};

	app.get('/health', healthHandler);
	app.get('/api/v1/health', healthHandler);

	app.get('/api/v1/version', async () => ({
		name: 'hledger-web-api',
		version: config.APP_VERSION,
		node: process.version
	}));

	registerJournalRoutes(app, config, journal);
	registerTransactionRoutes(app, repository);
	registerSearchRoutes(app, repository);
	registerSavedViewRoutes(app, repository);
	registerAccountRoutes(app, repository);
	registerMetaRoutes(app, repository, hledgerInfo);
	registerEventRoutes(app, journal, events);

	app.setNotFoundHandler((request, reply) => {
		reply.code(404).send({
			error: 'not_found',
			message: `No route for ${request.method} ${request.url}`
		});
	});

	app.setErrorHandler((error: FastifyError, request, reply) => {
		request.log.error({ err: error }, 'request failed');
		reply.code(error.statusCode ?? 500).send({
			error: error.code ?? 'internal_error',
			message: error.message
		});
	});

	return app;
}
