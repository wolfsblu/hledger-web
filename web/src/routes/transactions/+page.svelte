<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating, page as appPage } from '$app/state';
	import { untrack } from 'svelte';
	import type { SavedView, Transaction } from '@hledger-web/contracts';
	import { Check, Filter, Search, X } from 'lucide-svelte';
	import { browserApi } from '$lib/api/browser';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import ErrorPanel from '$lib/components/ErrorPanel.svelte';
	import FilterChips from '$lib/components/FilterChips.svelte';
	import FilterSheet from '$lib/components/FilterSheet.svelte';
	import LoadingSkeleton from '$lib/components/LoadingSkeleton.svelte';
	import SavedViewsMenu from '$lib/components/SavedViewsMenu.svelte';
	import TransactionDrawer from '$lib/components/TransactionDrawer.svelte';
	import TransactionTable from '$lib/components/TransactionTable.svelte';
	import {
		PAGE_SIZE,
		SORT_OPTIONS,
		buildSavedViewInput,
		filterChips,
		hasActiveFilters,
		savedViewToFilters,
		sortLabel,
		suggestedViewName,
		toApiQuery,
		transactionsQuery,
		type Filters
	} from '$lib/filters';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let extras = $state<Transaction[]>([]);
	let nextCursor = $state<string | null>(untrack(() => data.page?.nextCursor ?? null));
	let loadState = $state<'idle' | 'loading' | 'error'>('idle');
	let loadError = $state('');
	let search = $state(untrack(() => data.filters.q ?? ''));
	let filterOpen = $state(false);
	let tableHeight = $state(0);
	const initialSelectedId = untrack(() => data.selected?.id ?? appPage.url.searchParams.get('txn'));
	let activeId = $state<string | null>(initialSelectedId);
	let selectedId = $state<string | null>(initialSelectedId);
	let selectedSnapshot = $state<Transaction | null>(untrack(() => data.selected));
	let copied = $state(false);
	let toast = $state<string | null>(null);

	let searchTimer: ReturnType<typeof setTimeout> | null = null;
	let toastTimer: ReturnType<typeof setTimeout> | null = null;
	let lastQuery = '';
	let appliedKey = '';

	const items = $derived.by<Transaction[]>(() => {
		const seen: Record<string, true> = {};
		const result: Transaction[] = [];
		for (const transaction of [...(data.page?.items ?? []), ...extras]) {
			if (seen[transaction.id]) continue;
			seen[transaction.id] = true;
			result.push(transaction);
		}
		return result;
	});

	const chips = $derived(filterChips(data.filters));
	const filterCount = $derived(chips.length);
	const filtering = $derived(navigating.to?.route.id === '/transactions');
	const tableKey = $derived(`${data.filtersKey}|${data.page?.generation ?? 0}`);
	const selected = $derived.by<Transaction | null>(() => {
		if (!selectedId) return null;
		const current = items.find((transaction) => transaction.id === selectedId);
		if (current) return current;
		if (data.selected?.id === selectedId) return data.selected;
		if (selectedSnapshot?.id === selectedId) return selectedSnapshot;
		return null;
	});

	$effect(() => {
		const key = tableKey;
		if (key === appliedKey) return;
		appliedKey = key;
		extras = [];
		nextCursor = data.page?.nextCursor ?? null;
		loadState = 'idle';
		loadError = '';
		if (data.selected) {
			selectedId = data.selected.id;
			selectedSnapshot = data.selected;
		} else if (data.selectedError && selectedId) {
			selectedSnapshot = null;
		} else if (
			selectedId &&
			!data.page?.items.some((transaction) => transaction.id === selectedId)
		) {
			selectedId = null;
			selectedSnapshot = null;
		}
	});

	$effect(() => {
		const query = data.filters.q ?? '';
		if (query !== lastQuery) {
			lastQuery = query;
			search = query;
			if (searchTimer) {
				clearTimeout(searchTimer);
				searchTimer = null;
			}
		}
	});

	$effect(() => {
		if (typeof window === 'undefined') return;
		const media = window.matchMedia('(min-width: 1536px)');
		const sync = () => {
			if (media.matches) filterOpen = false;
		};
		sync();
		media.addEventListener('change', sync);
		return () => media.removeEventListener('change', sync);
	});

	$effect(() => {
		if (typeof window === 'undefined') return;
		const onKeydown = (event: KeyboardEvent) => {
			const target = event.target;
			const editing =
				target instanceof HTMLElement &&
				(target.tagName === 'INPUT' ||
					target.tagName === 'TEXTAREA' ||
					target.tagName === 'SELECT' ||
					target.isContentEditable);
			if (editing) return;

			if (event.key === '/') {
				event.preventDefault();
				focusSearch();
			} else if (event.key === 'j') {
				event.preventDefault();
				moveActive(1);
			} else if (event.key === 'k') {
				event.preventDefault();
				moveActive(-1);
			} else if (event.key === 'Enter' && activeId) {
				event.preventDefault();
				const transaction = items.find((candidate) => candidate.id === activeId);
				if (transaction) openTransaction(transaction);
			} else if (event.key === 'Escape') {
				if (selectedId) closeDrawer();
				else activeId = null;
			}
		};
		window.addEventListener('keydown', onKeydown);
		return () => window.removeEventListener('keydown', onKeydown);
	});

	$effect(() => {
		return () => {
			if (searchTimer) clearTimeout(searchTimer);
			if (toastTimer) clearTimeout(toastTimer);
		};
	});

	function showToast(message: string) {
		toast = message;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toast = null;
		}, 3500);
	}

	function applyFilters(patch: Partial<Filters>, options: { replace?: boolean } = {}) {
		const next: Filters = { ...data.filters, ...patch, cursor: undefined };
		const href = resolve(`/transactions?${transactionsQuery(next)}`);
		const current = `${appPage.url.pathname}${appPage.url.search}`;
		if (href === current) return;
		void goto(href, {
			reset: false,
			replace: options.replace ?? false
		});
	}

	function onSearchInput(event: Event) {
		const value = (event.currentTarget as HTMLInputElement).value;
		search = value;
		if (searchTimer) clearTimeout(searchTimer);
		searchTimer = setTimeout(() => {
			applyFilters({ q: value.trim() || undefined }, { replace: true });
		}, 50);
	}

	function clearSearch() {
		if (searchTimer) clearTimeout(searchTimer);
		search = '';
		applyFilters({ q: undefined }, { replace: true });
	}

	function focusSearch() {
		const input = document.getElementById('txn-search');
		if (input instanceof HTMLInputElement) {
			input.focus();
			input.select();
		}
	}

	function moveActive(direction: 1 | -1) {
		if (items.length === 0) return;
		const current = activeId ? items.findIndex((transaction) => transaction.id === activeId) : -1;
		let next: number;
		if (current === -1) next = direction === 1 ? 0 : items.length - 1;
		else next = Math.min(items.length - 1, Math.max(0, current + direction));
		activeId = items[next]?.id ?? null;
	}

	function openTransaction(transaction: Transaction) {
		activeId = transaction.id;
		selectedId = transaction.id;
		selectedSnapshot = transaction;
		copied = false;
		const url = new URL(appPage.url.toString());
		url.searchParams.set('txn', transaction.id);
		if (`${url.pathname}${url.search}` !== `${appPage.url.pathname}${appPage.url.search}`) {
			void goto(resolve(`/transactions?${url.searchParams.toString()}`), {
				replace: true,
				reset: false
			});
		}
	}

	function closeDrawer() {
		selectedId = null;
		selectedSnapshot = null;
		copied = false;
		const url = new URL(appPage.url.toString());
		url.searchParams.delete('txn');
		if (`${url.pathname}${url.search}` !== `${appPage.url.pathname}${appPage.url.search}`) {
			void goto(resolve(`/transactions?${url.searchParams.toString()}`), {
				replace: true,
				reset: false
			});
		}
	}

	function openAccount(account: string) {
		closeDrawer();
		applyFilters({ account });
	}

	async function loadMore() {
		if (!nextCursor || loadState === 'loading' || !data.page) return;
		loadState = 'loading';
		loadError = '';
		try {
			const page = await browserApi().listTransactions({
				...toApiQuery(data.filters, PAGE_SIZE),
				cursor: nextCursor
			});
			const existing: Record<string, true> = {};
			for (const transaction of items) existing[transaction.id] = true;
			extras = [...extras, ...page.items.filter((transaction) => !existing[transaction.id])];
			nextCursor = page.nextCursor;
			loadState = 'idle';
		} catch (error) {
			loadState = 'error';
			loadError = error instanceof Error ? error.message : 'The next page could not be loaded.';
		}
	}

	async function copyLink() {
		if (!selectedId) return;
		const url = new URL(appPage.url.toString());
		url.searchParams.set('txn', selectedId);
		try {
			await navigator.clipboard.writeText(url.toString());
			copied = true;
			showToast('Transaction link copied.');
		} catch {
			showToast('Could not copy automatically. The link is in the address bar.');
		}
	}

	function applyView(view: SavedView) {
		const query = transactionsQuery(savedViewToFilters(view));
		void goto(resolve(`/transactions?${query}`));
	}

	async function createView(name: string) {
		await browserApi().createSavedView(buildSavedViewInput(name, data.filters));
		await invalidateAll();
		showToast(`Saved view “${name}”.`);
	}

	async function renameView(view: SavedView, name: string) {
		await browserApi().updateSavedView(view.id, { name });
		await invalidateAll();
		showToast(`Renamed view to “${name}”.`);
	}

	async function deleteView(view: SavedView) {
		await browserApi().deleteSavedView(view.id);
		await invalidateAll();
		showToast(`Deleted view “${view.name}”.`);
	}

	function clearAll() {
		if (searchTimer) clearTimeout(searchTimer);
		search = '';
		applyFilters({
			from: undefined,
			to: undefined,
			account: undefined,
			q: undefined,
			status: undefined,
			minAmount: undefined,
			maxAmount: undefined,
			commodity: undefined,
			sort: undefined,
			cursor: undefined
		});
	}

	const suggestedName = $derived(suggestedViewName(data.filters));
	const sortValue = $derived(data.page?.sort ?? data.filters.sort ?? 'date_desc');
</script>

<svelte:head>
	<title>Register · hledger-web</title>
</svelte:head>

<div class="flex h-full min-h-0 flex-col">
	<div
		class="shrink-0 border-b border-[var(--color-line)] bg-[var(--color-bg)] px-2.5 pb-1.5 pt-2 sm:px-3"
	>
		<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
			<div class="flex min-w-0 items-baseline gap-2">
				<h1 class="text-[17px] font-semibold leading-5 tracking-tight">Register</h1>
				<span class="hidden text-[10.5px] text-[var(--color-muted)] sm:inline">
					Double-entry journal
				</span>
			</div>

			<div class="ml-auto flex items-center gap-1.5">
				<button
					type="button"
					class="btn h-8 2xl:hidden"
					onclick={() => (filterOpen = true)}
					data-testid="open-filters"
				>
					<Filter class="size-3.5" aria-hidden="true" />
					Filters
					{#if filterCount > 0}
						<span
							class="border border-[var(--color-accent-line)] bg-[var(--color-accent-soft)] px-1 text-[9px] font-bold text-[var(--color-accent)]"
						>
							{filterCount}
						</span>
					{/if}
				</button>

				<SavedViewsMenu
					views={data.savedViews}
					{suggestedName}
					onapply={applyView}
					oncreate={createView}
					onrename={renameView}
					ondelete={deleteView}
				/>

				<label class="inline-flex items-center">
					<span class="sr-only">Sort transactions</span>
					<select
						value={sortValue}
						onchange={(event) =>
							applyFilters({
								sort: (event.currentTarget as HTMLSelectElement).value as Filters['sort']
							})}
						class="select h-8 w-auto text-[11px]"
						data-testid="sort-select"
					>
						{#each SORT_OPTIONS as option (option.value)}
							<option value={option.value}>{option.label}</option>
						{/each}
					</select>
				</label>
			</div>
		</div>

		<div class="mt-1.5 flex items-center gap-2">
			<div class="relative min-w-0 max-w-md flex-1">
				<label for="txn-search" class="sr-only">Search transactions</label>
				<Search
					class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--color-subtle)]"
					aria-hidden="true"
				/>
				<input
					id="txn-search"
					type="search"
					value={search}
					oninput={onSearchInput}
					placeholder="Search description, payee, account…"
					class="h-8 w-full border border-[var(--color-line)] bg-[var(--color-panel)] pl-8 pr-16 text-[11.5px] text-[var(--color-text)] placeholder:text-[var(--color-subtle)]"
					autocomplete="off"
					data-testid="search-input"
				/>
				{#if search}
					<button
						type="button"
						class="absolute right-9 top-1/2 grid size-5 -translate-y-1/2 place-items-center text-[var(--color-muted)] hover:text-[var(--color-text)]"
						aria-label="Clear search"
						onclick={clearSearch}
						data-testid="clear-search"
					>
						<X class="size-3" aria-hidden="true" />
					</button>
				{/if}
				<kbd
					class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-subtle)]"
				>
					<span class="kbd">/</span>
				</kbd>
			</div>

			<div class="hidden items-baseline gap-1 text-[10.5px] text-[var(--color-muted)] sm:flex">
				<span
					data-testid="result-total"
					class="amount text-[12px] font-semibold text-[var(--color-text)]"
				>
					{data.page ? data.page.total.toLocaleString('en-US') : '—'}
				</span>
				<span>{data.page?.total === 1 ? 'entry' : 'entries'}</span>
				<span class="text-[var(--color-subtle)]">·</span>
				<span class="truncate">{sortLabel(sortValue)}</span>
			</div>

			{#if filtering}
				<span
					class="inline-flex shrink-0 items-center gap-1 text-[10px] text-[var(--color-accent)]"
					aria-live="polite"
				>
					<span class="size-1 animate-pulse rounded-full bg-current"></span>
					Updating
				</span>
			{/if}
		</div>

		<div class="mt-1 flex h-[22px] items-center gap-2">
			<div class="min-w-0 flex-1">
				<FilterChips {chips} onremove={(chip) => applyFilters(chip.patch)} onclear={clearAll} />
			</div>
			{#if !data.page}
				<span class="text-[10px] text-[var(--color-danger)]">List unavailable</span>
			{/if}
		</div>
	</div>

	<div class="flex min-h-0 flex-1 gap-1.5 p-1.5">
		<FilterSheet
			variant="inline"
			open={filterOpen}
			filters={data.filters}
			accounts={data.accounts}
			commodities={data.meta.commodities}
			desktopHeight={tableHeight}
			onapply={(patch) => applyFilters(patch)}
			onclear={clearAll}
			onclose={() => (filterOpen = false)}
		/>

		<div class="flex min-w-0 flex-1 flex-col">
			{#if data.error}
				<div class="p-2">
					<ErrorPanel
						title="The register could not be loaded"
						message={data.error.message}
						status={data.error.status}
						onretry={() => void invalidateAll()}
					>
						{#snippet actions()}
							{#if hasActiveFilters(data.filters)}
								<button type="button" class="btn" onclick={clearAll}>Clear filters</button>
							{/if}
							<a href={resolve('/transactions')} class="btn">Open unfiltered register</a>
						{/snippet}
					</ErrorPanel>
				</div>
			{:else if !data.page}
				<div class="min-h-0 flex-1 border border-[var(--color-line)] bg-[var(--color-panel)]">
					<LoadingSkeleton rows={10} />
				</div>
			{:else if items.length === 0}
				<div class="p-2">
					<EmptyState
						title={hasActiveFilters(data.filters)
							? 'No entries match these filters'
							: 'The journal is empty'}
						description={hasActiveFilters(data.filters)
							? 'Try a broader period, remove an account constraint, or clear the search. Filters live in the URL, so Back also works.'
							: 'Add transactions to the journal; the sync will index them here automatically.'}
					>
						{#snippet actions()}
							{#if hasActiveFilters(data.filters)}
								<button type="button" class="btn-primary" onclick={clearAll}>
									Clear all filters
								</button>
							{/if}
							<a href={resolve('/accounts')} class="btn">Browse accounts</a>
						{/snippet}
					</EmptyState>
				</div>
			{:else}
				<div class="flex min-h-0 flex-1 flex-col" aria-busy={filtering}>
					<TransactionTable
						{items}
						total={data.page.total}
						sort={sortValue}
						{activeId}
						resetKey={tableKey}
						onopen={openTransaction}
						onactive={(id) => (activeId = id)}
						onheight={(height) => (tableHeight = height)}
						hasMore={Boolean(nextCursor)}
						loadingMore={loadState === 'loading'}
						loadMoreError={loadState === 'error' ? loadError : ''}
						{filtering}
						onloadmore={loadMore}
					/>
				</div>
			{/if}
		</div>

		{#if selectedId}
			<TransactionDrawer
				open
				transaction={selected}
				error={data.selectedError}
				{copied}
				onclose={closeDrawer}
				oncopy={copyLink}
				onopenaccount={openAccount}
			/>
		{/if}
	</div>
</div>

<FilterSheet
	variant="drawer"
	open={filterOpen}
	filters={data.filters}
	accounts={data.accounts}
	commodities={data.meta.commodities}
	onapply={(patch) => applyFilters(patch)}
	onclear={clearAll}
	onclose={() => (filterOpen = false)}
/>

{#if toast}
	<div
		class="fixed bottom-7 right-3 z-50 flex max-w-sm items-center gap-2 border border-[var(--color-line-strong)] bg-[var(--color-panel)] px-2.5 py-1.5 text-[11px] shadow-[var(--shadow-overlay)]"
		role="status"
		aria-live="polite"
	>
		<Check class="size-3.5 text-[var(--color-ok)]" aria-hidden="true" />
		<span>{toast}</span>
		<button
			type="button"
			class="grid size-4 place-items-center text-[var(--color-muted)] hover:text-[var(--color-text)]"
			aria-label="Dismiss notification"
			onclick={() => (toast = null)}
		>
			<X class="size-3" aria-hidden="true" />
		</button>
	</div>
{/if}
