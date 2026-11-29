import type { FastifyInstance, FastifyReply } from 'fastify';
import { SyncResponse, type JournalStatus } from '@hledger-web/contracts';
import type { AppConfig } from '../config.js';
import type { JournalService } from '../journal/service.js';

export function registerJournalRoutes(
	app: FastifyInstance,
	config: AppConfig,
	journal: JournalService | null
): void {
	app.get('/api/v1/journal/status', async (_request, reply) => {
		if (!journal) return serviceUnavailable(reply, 'journal');
		return await journal.status();
	});

	app.post('/api/v1/journal/sync', async (request, reply) => {
		if (!journal) return serviceUnavailable(reply, 'journal');
		if (config.SYNC_TOKEN && request.headers['x-sync-token'] !== config.SYNC_TOKEN) {
			return reply.code(401).send({
				error: 'unauthorized',
				message: 'A valid X-Sync-Token header is required'
			});
		}

		const result = journal.requestSync('manual', { force: true });
		const status: JournalStatus = await journal.status();
		return reply.code(202).send(
			SyncResponse.parse({
				accepted: result.accepted,
				coalesced: result.coalesced,
				status
			})
		);
	});
}

function serviceUnavailable(reply: FastifyReply, feature: string) {
	return reply.code(503).send({
		error: 'unavailable',
		message: `${feature} is not configured`
	});
}
