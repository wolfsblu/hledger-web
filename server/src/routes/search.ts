import type { FastifyInstance, FastifyReply } from 'fastify';
import { TransactionsQuery } from '@hledger-web/contracts';
import type { JournalRepository } from '../db/repository.js';
import { planTransactionSearch } from '../db/search-query.js';

export function registerSearchRoutes(
	app: FastifyInstance,
	repository: JournalRepository | null
): void {
	app.get('/api/v1/search/facets', async (request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'search facets');

		const parsed = TransactionsQuery.safeParse(request.query);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'invalid_query',
				message: 'Invalid facet query',
				issues: parsed.error.issues
			});
		}

		const plan = planTransactionSearch(parsed.data);
		if (!plan.ok) {
			return reply.code(400).send({
				error: 'invalid_query',
				message: `Invalid search query: ${plan.error}`
			});
		}

		return await repository.getFacets(parsed.data, plan.plan);
	});
}

function serviceUnavailable(reply: FastifyReply, feature: string) {
	return reply.code(503).send({
		error: 'unavailable',
		message: `${feature} is not configured`
	});
}
