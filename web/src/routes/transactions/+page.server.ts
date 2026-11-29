import type { Transaction, TransactionsPage as TransactionsPageDto } from '@hledger-web/contracts';
import { ApiError } from '$lib/api/client';
import { serverApi } from '$lib/api/server';
import { PAGE_SIZE, filtersKey, parseFilters, toApiQuery, type Filters } from '$lib/filters';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, url }) => {
	const parsed = parseFilters(url.searchParams);
	const txnId = url.searchParams.get('txn');

	if (!parsed.ok) {
		return failed(parsed.message, 400, {});
	}

	const filters: Filters = parsed.filters;
	const api = serverApi(fetch);

	try {
		const page = await api.listTransactions(toApiQuery(filters, PAGE_SIZE));

		let selected: Transaction | null = null;
		let selectedError: string | null = null;
		if (txnId) {
			try {
				selected = await api.getTransaction(txnId);
			} catch (error) {
				selectedError =
					error instanceof ApiError && error.status === 404
						? 'That transaction no longer exists in the journal.'
						: 'The transaction could not be loaded.';
			}
		}

		return {
			filters,
			filtersKey: filtersKey(filters),
			page,
			selected,
			selectedError,
			error: null
		};
	} catch (error) {
		return failed(
			error instanceof Error ? error.message : 'The transaction list could not be loaded',
			error instanceof ApiError ? error.status : 503,
			{ filters, filtersKey: filtersKey(filters) }
		);
	}
};

function failed(
	message: string,
	status: number,
	extra: { filters?: Filters; filtersKey?: string }
): {
	filters: Filters;
	filtersKey: string;
	page: TransactionsPageDto | null;
	selected: Transaction | null;
	selectedError: null;
	error: { message: string; status: number };
} {
	return {
		filters: extra.filters ?? {},
		filtersKey: extra.filtersKey ?? '',
		page: null,
		selected: null,
		selectedError: null,
		error: { message, status }
	};
}
