import type { FastifyInstance, FastifyReply } from 'fastify';
import type { AccountsResponse, AccountTreeResponse } from '@hledger-web/contracts';
import type { JournalRepository } from '../db/repository.js';
import { buildAccountTree } from '../services/accounts.js';

export function registerAccountRoutes(
	app: FastifyInstance,
	repository: JournalRepository | null
): void {
	app.get('/api/v1/accounts', async (_request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'accounts');
		const items = await repository.listAccounts();
		const response: AccountsResponse = { items };
		return response;
	});

	app.get('/api/v1/accounts/tree', async (_request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'accounts');
		const accounts = await repository.listAccounts();
		const response: AccountTreeResponse = { items: buildAccountTree(accounts) };
		return response;
	});
}

function serviceUnavailable(reply: FastifyReply, feature: string) {
	return reply.code(503).send({
		error: 'unavailable',
		message: `${feature} is not configured`
	});
}
