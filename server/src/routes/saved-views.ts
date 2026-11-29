import type { FastifyInstance, FastifyReply } from 'fastify';
import { SavedViewInput, SavedViewUpdate, SavedViewsResponse } from '@hledger-web/contracts';
import { z } from 'zod';
import type { JournalRepository } from '../db/repository.js';
import { planTransactionSearch } from '../db/search-query.js';

const IdParams = z.object({ id: z.uuid() });

export function registerSavedViewRoutes(
	app: FastifyInstance,
	repository: JournalRepository | null
): void {
	app.get('/api/v1/saved-views', async (_request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'saved views');
		const items = await repository.listSavedViews();
		return SavedViewsResponse.parse({ items });
	});

	app.post('/api/v1/saved-views', async (request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'saved views');
		const parsed = SavedViewInput.safeParse(request.body);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'invalid_body',
				message: 'Invalid saved view',
				issues: parsed.error.issues
			});
		}
		const plan = planTransactionSearch(parsed.data.query);
		if (!plan.ok) {
			return reply.code(400).send({
				error: 'invalid_query',
				message: `Invalid saved view query: ${plan.error}`
			});
		}
		const saved = await repository.createSavedView(parsed.data);
		return reply.code(201).send(saved);
	});

	app.patch<{ Params: { id: string } }>('/api/v1/saved-views/:id', async (request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'saved views');
		const params = IdParams.safeParse(request.params);
		if (!params.success) {
			return reply.code(400).send({
				error: 'invalid_id',
				message: 'The saved view id must be a UUID'
			});
		}
		const parsed = SavedViewUpdate.safeParse(request.body);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'invalid_body',
				message: 'Invalid saved view update',
				issues: parsed.error.issues
			});
		}
		if (parsed.data.query) {
			const plan = planTransactionSearch(parsed.data.query);
			if (!plan.ok) {
				return reply.code(400).send({
					error: 'invalid_query',
					message: `Invalid saved view query: ${plan.error}`
				});
			}
		}
		const saved = await repository.updateSavedView(params.data.id, parsed.data);
		if (!saved) {
			return reply.code(404).send({
				error: 'not_found',
				message: `No saved view with id ${params.data.id}`
			});
		}
		return saved;
	});

	app.delete<{ Params: { id: string } }>('/api/v1/saved-views/:id', async (request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'saved views');
		const params = IdParams.safeParse(request.params);
		if (!params.success) {
			return reply.code(400).send({
				error: 'invalid_id',
				message: 'The saved view id must be a UUID'
			});
		}
		const deleted = await repository.deleteSavedView(params.data.id);
		if (!deleted) {
			return reply.code(404).send({
				error: 'not_found',
				message: `No saved view with id ${params.data.id}`
			});
		}
		return reply.code(204).send();
	});

	app.get<{ Params: { id: string } }>('/api/v1/saved-views/:id', async (request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'saved views');
		const params = IdParams.safeParse(request.params);
		if (!params.success) {
			return reply.code(400).send({
				error: 'invalid_id',
				message: 'The saved view id must be a UUID'
			});
		}
		const views = await repository.listSavedViews();
		const saved = views.find((view) => view.id === params.data.id);
		if (!saved) {
			return reply.code(404).send({
				error: 'not_found',
				message: `No saved view with id ${params.data.id}`
			});
		}
		return saved;
	});
}

function serviceUnavailable(reply: FastifyReply, feature: string) {
	return reply.code(503).send({
		error: 'unavailable',
		message: `${feature} is not configured`
	});
}
