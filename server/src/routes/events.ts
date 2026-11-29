import type { FastifyInstance, FastifyReply } from 'fastify';
import type { JournalEvent } from '@hledger-web/contracts';
import type { JournalService } from '../journal/service.js';
import type { JournalEvents } from '../services/events.js';

export function registerEventRoutes(
	app: FastifyInstance,
	journal: JournalService | null,
	events: JournalEvents | null
): void {
	app.get('/api/v1/events', async (request, reply) => {
		if (!journal || !events) return serviceUnavailable(reply, 'events');
		const status = await journal.status();

		reply.hijack();
		const response = reply.raw;
		response.writeHead(200, {
			'content-type': 'text/event-stream; charset=utf-8',
			'cache-control': 'no-cache, no-transform',
			connection: 'keep-alive',
			'x-accel-buffering': 'no'
		});
		response.write('retry: 3000\n\n');

		const send = (event: JournalEvent) => {
			if (response.writableEnded) return;
			response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
		};

		send({ type: 'journal:status', status });
		const unsubscribe = events.subscribe(send);
		const heartbeat = setInterval(() => {
			if (!response.writableEnded) response.write(': ping\n\n');
		}, 15_000);
		heartbeat.unref();

		let cleaned = false;
		const cleanup = () => {
			if (cleaned) return;
			cleaned = true;
			clearInterval(heartbeat);
			unsubscribe();
			if (!response.writableEnded) response.end();
		};
		request.raw.on('close', cleanup);
		response.on('close', cleanup);

		return reply;
	});
}

function serviceUnavailable(reply: FastifyReply, feature: string) {
	return reply.code(503).send({
		error: 'unavailable',
		message: `${feature} is not configured`
	});
}
