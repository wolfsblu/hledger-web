import type { FastifyInstance, FastifyReply } from 'fastify';
import type { MetaResponse } from '@hledger-web/contracts';
import type { HledgerInfo } from '../hledger/info.js';
import type { JournalRepository } from '../db/repository.js';

export function registerMetaRoutes(
	app: FastifyInstance,
	repository: JournalRepository | null,
	hledgerInfo: HledgerInfo | null
): void {
	app.get('/api/v1/meta', async (_request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'meta');
		const meta = await repository.getMeta();
		const response: MetaResponse = {
			...meta,
			hledgerVersion: hledgerInfo?.peek() ?? null
		};
		return response;
	});
}

function serviceUnavailable(reply: FastifyReply, feature: string) {
	return reply.code(503).send({
		error: 'unavailable',
		message: `${feature} is not configured`
	});
}
