import type { AccountTreeNode, MetaResponse, SavedView } from '@hledger-web/contracts';
import { serverApi } from '$lib/api/server';
import type { LayoutServerLoad } from './$types';

const EMPTY_META: MetaResponse = {
	payees: [],
	tags: [],
	commodities: [],
	hledgerVersion: null
};

export const load: LayoutServerLoad = async ({ fetch }) => {
	const api = serverApi(fetch);

	const [journal, savedViews, accounts, meta] = await Promise.allSettled([
		api.getJournalStatus(),
		api.listSavedViews(),
		api.getAccountTree(),
		api.getMeta()
	]);

	const errors: string[] = [];
	if (journal.status === 'rejected') errors.push(errorMessage(journal.reason));
	if (accounts.status === 'rejected') errors.push(errorMessage(accounts.reason));
	if (savedViews.status === 'rejected')
		errors.push(`Saved views: ${errorMessage(savedViews.reason)}`);
	if (meta.status === 'rejected') errors.push(`Metadata: ${errorMessage(meta.reason)}`);

	return {
		journal: journal.status === 'fulfilled' ? journal.value : null,
		savedViews: savedViews.status === 'fulfilled' ? (savedViews.value.items as SavedView[]) : [],
		accounts: accounts.status === 'fulfilled' ? (accounts.value.items as AccountTreeNode[]) : [],
		meta: meta.status === 'fulfilled' ? meta.value : EMPTY_META,
		apiError: errors[0] ?? null
	};
};

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : 'The API is unavailable';
}
