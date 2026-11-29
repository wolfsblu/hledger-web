import type { TransactionsPage } from '@hledger-web/contracts';
import { datePresetRange } from '$lib/dates';
import { serverApi } from '$lib/api/server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => {
	const api = serverApi(fetch);
	const now = new Date();
	try {
		const recent = await api.listTransactions({ limit: 8, sort: 'date_desc' });
		return {
			recent,
			quick: {
				thisMonth: datePresetRange('this-month', now),
				last30: datePresetRange('last30', now)
			},
			error: null
		};
	} catch (error) {
		return {
			recent: null as TransactionsPage | null,
			quick: {
				thisMonth: datePresetRange('this-month', now),
				last30: datePresetRange('last30', now)
			},
			error: error instanceof Error ? error.message : 'Recent transactions could not be loaded'
		};
	}
};
