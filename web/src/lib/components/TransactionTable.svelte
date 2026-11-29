<script lang="ts">
	import type { Transaction, TransactionSort } from '@hledger-web/contracts';
	import { Paperclip } from 'lucide-svelte';
	import { formatDate, formatDateGroup, weekdayShort } from '$lib/dates';
	import { primaryAmount } from '$lib/money';
	import AmountText from './AmountText.svelte';
	import HighlightText from './HighlightText.svelte';
	import StatusBadge from './StatusBadge.svelte';

	interface Props {
		items: Transaction[];
		total: number;
		sort: TransactionSort;
		activeId: string | null;
		resetKey: string;
		onopen: (transaction: Transaction) => void;
		onactive: (id: string) => void;
		onheight?: (height: number) => void;
		hasMore?: boolean;
		loadingMore?: boolean;
		loadMoreError?: string;
		filtering?: boolean;
		onloadmore?: () => void;
	}

	let {
		items,
		total,
		sort,
		activeId,
		resetKey,
		onopen,
		onactive,
		onheight,
		hasMore = false,
		loadingMore = false,
		loadMoreError = '',
		filtering = false,
		onloadmore
	}: Props = $props();

	type Row =
		| { kind: 'header'; key: string; date: string; count: number }
		| { kind: 'txn'; key: string; transaction: Transaction };

	const HEADER_HEIGHT = 36;
	const ROW_HEIGHT = 64;
	const OVERSCAN = 8;

	/**
	 * Two columns on phones (description + amount), four at `sm` (date/status/
	 * description/amount), five at `lg` (postings appear), and the full six-column
	 * desktop layout only at `xl`. Fixed columns at 1280px sum to less than the
	 * available table width, so headings never overlap.
	 */
	const TABLE_GRID =
		'grid-cols-[minmax(0,1fr)_7rem] sm:grid-cols-[6.5rem_5rem_minmax(0,1fr)_8.5rem] lg:grid-cols-[6.5rem_5rem_minmax(0,1fr)_10rem_8.5rem] xl:grid-cols-[7.5rem_6rem_minmax(0,1fr)_13rem_9rem_5rem]';

	let root = $state<HTMLDivElement | null>(null);
	let container = $state<HTMLDivElement | null>(null);
	let scrollTop = $state(0);
	let viewportHeight = $state(600);
	let mounted = $state(false);

	const rows = $derived.by<Row[]>(() => {
		const output: Row[] = [];
		let groupDate: string | null = null;
		let header: Extract<Row, { kind: 'header' }> | null = null;
		for (const transaction of items) {
			if (transaction.date !== groupDate) {
				groupDate = transaction.date;
				header = {
					kind: 'header',
					key: `header-${transaction.date}`,
					date: transaction.date,
					count: 0
				};
				output.push(header);
			}
			if (header) header.count += 1;
			output.push({ kind: 'txn', key: `txn-${transaction.id}`, transaction });
		}
		return output;
	});

	const layout = $derived.by(() => {
		let top = 0;
		return rows.map((row) => {
			const height = row.kind === 'header' ? HEADER_HEIGHT : ROW_HEIGHT;
			const entry = { row, top, height };
			top += height;
			return entry;
		});
	});

	const totalHeight = $derived(
		layout.length > 0 ? layout[layout.length - 1]!.top + layout[layout.length - 1]!.height : 0
	);

	/**
	 * Before hydration (and without JS) render a bounded number of real rows.
	 * The server sends at most one 100-row page, so this keeps SSR output useful
	 * without ever emitting a 10k-node HTML payload.
	 */
	const fallbackRows = $derived(items.length > 500 ? layout.slice(0, 120) : layout);

	function firstVisibleIndex(offset: number): number {
		let low = 0;
		let high = layout.length - 1;
		let result = layout.length;
		while (low <= high) {
			const mid = (low + high) >> 1;
			const entry = layout[mid]!;
			if (entry.top + entry.height < offset) low = mid + 1;
			else {
				result = mid;
				high = mid - 1;
			}
		}
		return Math.max(0, result);
	}

	const visible = $derived.by(() => {
		if (!mounted) return layout;
		const start = Math.max(0, firstVisibleIndex(scrollTop) - OVERSCAN);
		const end = firstVisibleIndex(scrollTop + viewportHeight) + OVERSCAN + 1;
		return layout.slice(start, Math.min(layout.length, end));
	});

	$effect(() => {
		if (!root || typeof ResizeObserver === 'undefined') return;
		const report = () => onheight?.(root!.getBoundingClientRect().height);
		report();
		const observer = new ResizeObserver(report);
		observer.observe(root);
		return () => observer.disconnect();
	});

	$effect(() => {
		mounted = true;
		const element = container;
		if (!element || typeof ResizeObserver === 'undefined') return;
		const updateHeight = () => {
			viewportHeight = element.clientHeight;
		};
		updateHeight();
		const observer = new ResizeObserver(updateHeight);
		observer.observe(element);
		const onScroll = () => {
			scrollTop = element.scrollTop;
		};
		element.addEventListener('scroll', onScroll, { passive: true });
		return () => {
			observer.disconnect();
			element.removeEventListener('scroll', onScroll);
		};
	});

	$effect(() => {
		void resetKey;
		scrollTop = 0;
		if (container) container.scrollTop = 0;
	});

	$effect(() => {
		if (!mounted || !activeId || !container) return;
		const entry = layout.find(
			(candidate) => candidate.row.kind === 'txn' && candidate.row.transaction.id === activeId
		);
		if (!entry) return;
		const viewportBottom = scrollTop + viewportHeight;
		if (entry.top < scrollTop) {
			container.scrollTop = Math.max(0, entry.top - 8);
		} else if (entry.top + entry.height > viewportBottom) {
			container.scrollTop = entry.top + entry.height - viewportHeight + 8;
		}
	});

	function postingAccounts(transaction: Transaction): { label: string; full: string }[] {
		return transaction.postings.slice(0, 2).map((posting) => {
			const parts = posting.account.split(':');
			return { label: parts[parts.length - 1] ?? posting.account, full: posting.account };
		});
	}

	function ariaSort(
		column: 'date' | 'amount' | 'description'
	): 'ascending' | 'descending' | undefined {
		const map: Record<string, string> = {
			date_asc: 'date',
			date_desc: 'date',
			amount_asc: 'amount',
			amount_desc: 'amount',
			description_asc: 'description',
			description_desc: 'description'
		};
		if (map[sort] !== column) return undefined;
		return sort.endsWith('asc') ? 'ascending' : 'descending';
	}
</script>

<div
	bind:this={root}
	class="overflow-hidden rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)]"
	data-testid="transaction-table"
>
	<div
		class="hidden border-b border-[var(--color-line)] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-subtle)] sm:grid sm:gap-3 {TABLE_GRID}"
		role="row"
	>
		<span role="columnheader" aria-sort={ariaSort('date')}>Date</span>
		<span role="columnheader" class="hidden sm:block">Status</span>
		<span role="columnheader" aria-sort={ariaSort('description')}>Description / payee</span>
		<span role="columnheader" class="hidden lg:block">Postings</span>
		<span role="columnheader" class="text-right" aria-sort={ariaSort('amount')}>Amount</span>
		<span role="columnheader" class="hidden text-right xl:block">Source</span>
	</div>

	<div
		bind:this={container}
		class="scrollbar-thin relative h-[calc(100vh-22.7rem)] min-h-[22rem] overflow-y-auto sm:h-[calc(100vh-20rem)] xl:h-[calc(100vh-283px)]"
		role="rowgroup"
		data-testid="transaction-rows"
	>
		{#if items.length === 0}
			<div class="p-8 text-center text-sm text-[var(--color-muted)]">No transactions.</div>
		{:else if !mounted}
			{#each fallbackRows as entry (entry.row.key)}
				{@render rowContent(entry.row, entry.height)}
			{/each}
		{:else}
			<div class="relative" style={`height: ${totalHeight}px`}>
				{#each visible as entry (entry.row.key)}
					<div
						style={`position: absolute; top: ${entry.top}px; left: 0; right: 0; height: ${entry.height}px`}
					>
						{@render rowContent(entry.row, entry.height)}
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<div
		class="flex h-12 items-center justify-between gap-3 border-t border-[var(--color-line)] px-4 text-[11px] text-[var(--color-muted)]"
		aria-live="polite"
	>
		<span class="shrink-0">
			Showing {items.length.toLocaleString('en-US')} of {total.toLocaleString('en-US')}
		</span>
		<div class="flex min-w-0 items-center justify-end gap-3">
			{#if loadMoreError}
				<span class="truncate text-[var(--color-danger)]" role="alert">{loadMoreError}</span>
			{/if}
			<span class="hidden lg:inline">j / k to move · Enter to open</span>
			{#if hasMore}
				<button
					type="button"
					class="inline-flex h-8 shrink-0 items-center rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-panel)] px-2.5 text-[11px] font-semibold text-[var(--color-text)] hover:bg-[var(--color-panel-raised)] disabled:opacity-50"
					disabled={loadingMore || filtering}
					onclick={() => onloadmore?.()}
					data-testid="load-more"
				>
					{loadingMore ? 'Loading…' : 'Load more'}
				</button>
			{/if}
		</div>
	</div>
</div>

{#snippet rowContent(row: Row, height: number)}
	{#if row.kind === 'header'}
		<div
			class="flex items-center justify-between gap-2 border-b border-[var(--color-line)] bg-[var(--color-panel-raised)]/80 px-4 text-[11px] font-semibold text-[var(--color-muted)]"
			style={`height: ${height}px`}
			role="row"
		>
			<span>{formatDateGroup(row.date)}</span>
			<span class="tabular font-normal text-[var(--color-subtle)]">
				{row.count}
				{row.count === 1 ? 'transaction' : 'transactions'}
			</span>
		</div>
	{:else}
		{@const transaction = row.transaction}
		{@const amount = primaryAmount(transaction)}
		<div
			role="row"
			tabindex="0"
			aria-selected={activeId === transaction.id}
			class="grid h-full cursor-pointer items-center gap-3 border-b border-[var(--color-line)]/70 px-4 text-sm transition-colors hover:bg-[var(--color-panel-hover)] {TABLE_GRID} {activeId ===
			transaction.id
				? 'txn-row-active'
				: ''}"
			style={`height: ${height}px`}
			onclick={() => onopen(transaction)}
			onkeydown={(event) => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					onopen(transaction);
				}
			}}
			onfocus={() => onactive(transaction.id)}
			data-testid={`transaction-row-${transaction.id}`}
		>
			<div class="hidden min-w-0 sm:block">
				<p class="truncate text-xs font-medium">{formatDate(transaction.date)}</p>
				<p class="text-[10px] text-[var(--color-subtle)]">{weekdayShort(transaction.date)}</p>
			</div>
			<div class="hidden sm:block">
				<StatusBadge status={transaction.status} />
			</div>
			<div class="min-w-0">
				<p class="flex min-w-0 items-center gap-1.5 font-medium">
					<span class="shrink-0 sm:hidden">
						<StatusBadge status={transaction.status} compact />
					</span>
					<span class="min-w-0 truncate">
						<HighlightText highlight={transaction.highlight} fallback={transaction.description} />
					</span>
				</p>
				<p class="truncate text-[11px] text-[var(--color-muted)]">
					{#if transaction.payee && transaction.payee !== transaction.description}
						{transaction.payee}
					{:else}
						{transaction.postings.length} postings
					{/if}
					{#if transaction.importBatchId}
						<span class="font-semibold text-[var(--color-accent)] xl:hidden"> · imported</span>
					{/if}
					{#if transaction.comment}
						<span class="text-[var(--color-subtle)]"> · {transaction.comment}</span>
					{/if}
				</p>
			</div>
			<div class="hidden min-w-0 lg:block">
				<div class="flex flex-wrap gap-1">
					{#each postingAccounts(transaction) as account (account.full)}
						<span
							class="max-w-full truncate rounded bg-[var(--color-panel-raised)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted)]"
							title={account.full}
						>
							{account.label}
						</span>
					{/each}
					{#if transaction.postings.length > 2}
						<span class="text-[10px] text-[var(--color-subtle)]">
							+{transaction.postings.length - 2}
						</span>
					{/if}
				</div>
			</div>
			<div class="flex justify-end">
				{#if amount}
					<AmountText amount={amount.amount} commodity={amount.commodity} />
				{:else}
					<span class="text-xs text-[var(--color-subtle)]">—</span>
				{/if}
			</div>
			<div class="hidden justify-end xl:flex">
				{#if transaction.importBatchId}
					<span
						class="inline-flex items-center gap-1 rounded-full bg-[var(--color-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-accent)]"
						title={`Import batch ${transaction.importBatchId}`}
					>
						<Paperclip class="size-2.5" aria-hidden="true" />
						import
					</span>
				{:else}
					<span class="text-[10px] text-[var(--color-subtle)]">journal</span>
				{/if}
			</div>
		</div>
	{/if}
{/snippet}
