import { json } from '@sveltejs/kit';

export const GET = () =>
	json(
		{
			status: 'ok',
			service: 'hledger-web',
			timestamp: new Date().toISOString()
		},
		{
			headers: { 'cache-control': 'no-store' }
		}
	);
