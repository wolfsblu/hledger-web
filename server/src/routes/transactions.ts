import type { FastifyInstance, FastifyReply } from 'fastify';
import { TransactionsQuery } from '@hledger-web/contracts';
import {
	decodeTransactionCursor,
	type JournalRepository,
	type TransactionCursor
} from '../db/repository.js';
import { planTransactionSearch } from '../db/search-query.js';

export function registerTransactionRoutes(
	app: FastifyInstance,
	repository: JournalRepository | null
): void {
	app.get('/api/v1/transactions', async (request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'transactions');

		const parsed = TransactionsQuery.safeParse(request.query);
		if (!parsed.success) {
			return reply.code(400).send({
				error: 'invalid_query',
				message: 'Invalid transaction query',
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

		let cursor: TransactionCursor | null = null;
		if (parsed.data.cursor) {
			cursor = decodeTransactionCursor(plan.plan.sort, parsed.data.cursor);
			if (!cursor) {
				return reply.code(400).send({
					error: 'invalid_cursor',
					message: 'The cursor is invalid or belongs to another sort order'
				});
			}
		}

		return await repository.listTransactions(parsed.data, cursor, plan.plan);
	});

	app.get<{ Params: { id: string } }>('/api/v1/transactions/:id', async (request, reply) => {
		if (!repository) return serviceUnavailable(reply, 'transactions');
		const transaction = await repository.getTransaction(request.params.id);
		if (!transaction) {
			return reply.code(404).send({
				error: 'not_found',
				message: `No transaction with id ${request.params.id}`
			});
		}
		return transaction;
	});
}

function serviceUnavailable(reply: FastifyReply, feature: string) {
	return reply.code(503).send({
		error: 'unavailable',
		message: `${feature} is not configured`
	});
}
