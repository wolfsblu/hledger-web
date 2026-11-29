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

export interface AppDependencies {
	config: AppConfig;
	health: HealthService;
	logger?: FastifyServerOptions['logger'];
}

export async function buildApp(dependencies: AppDependencies): Promise<FastifyInstance> {
	const { config, health } = dependencies;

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
