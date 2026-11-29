<script lang="ts">
	import type { JournalStatus } from '@hledger-web/contracts';
	import { CircleHelp } from 'lucide-svelte';
	import { formatTimestamp } from '$lib/dates';

	interface Props {
		journal: JournalStatus | null;
		onopenhelp: () => void;
		onopenpalette: () => void;
	}

	let { journal, onopenhelp, onopenpalette }: Props = $props();

	const tone = $derived.by(() => {
		if (!journal) return 'danger';
		if (journal.sync.running || journal.state === 'syncing') return 'warning';
		if (journal.lastError) return 'danger';
		return 'ok';
	});

	const label = $derived.by(() => {
		if (!journal) return 'API offline';
		if (journal.sync.running || journal.state === 'syncing') return 'Syncing journal';
		if (journal.lastError) return journal.lastSuccessAt ? 'Index stale' : 'Sync error';
		return 'Journal ready';
	});

	const dot = $derived(
		tone === 'ok'
			? 'bg-[var(--color-ok)]'
			: tone === 'warning'
				? 'bg-[var(--color-warning)]'
				: 'bg-[var(--color-danger)]'
	);
</script>

<footer
	class="chrome z-30 flex h-[var(--statusbar-h)] shrink-0 items-center gap-3 border-t border-[var(--color-line)] px-2 text-[10.5px] text-[var(--color-muted)] sm:px-3"
	data-testid="status-bar"
>
	<span class="flex min-w-0 items-center gap-1.5">
		<span class="size-1.5 shrink-0 rounded-full {dot}"></span>
		<span class="truncate font-medium text-[var(--color-text)]">{label}</span>
		{#if journal?.sync.running || journal?.state === 'syncing'}
			<span class="hidden animate-pulse text-[var(--color-subtle)] sm:inline">…</span>
		{/if}
	</span>

	<span class="hidden h-3 w-px bg-[var(--color-line)] sm:block" aria-hidden="true"></span>
	<span class="hidden shrink-0 sm:inline">
		<span class="amount text-[var(--color-text)]">
			{journal ? journal.counts.transactions.toLocaleString('en-US') : '—'}
		</span>
		transactions
	</span>
	<span class="hidden shrink-0 md:inline">
		<span class="amount text-[var(--color-text)]">
			{journal ? journal.counts.postings.toLocaleString('en-US') : '—'}
		</span>
		postings
	</span>
	<span class="hidden shrink-0 md:inline">
		<span class="amount text-[var(--color-text)]">
			{journal ? journal.counts.accounts.toLocaleString('en-US') : '—'}
		</span>
		accounts
	</span>
	<span class="hidden shrink-0 lg:inline">
		<span class="amount text-[var(--color-text)]">gen {journal?.generation ?? '—'}</span>
	</span>

	<span class="ml-auto hidden shrink-0 text-[var(--color-subtle)] lg:inline">
		{journal ? `synced ${formatTimestamp(journal.lastSuccessAt)}` : 'no journal'}
	</span>
	<span class="hidden shrink-0 text-[var(--color-subtle)] xl:inline">
		hledger {journal?.hledgerVersion ?? 'unknown'}
	</span>

	<span class="ml-auto h-3 w-px bg-[var(--color-line)] sm:ml-0" aria-hidden="true"></span>
	<button
		type="button"
		class="shrink-0 rounded px-1 py-0.5 hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
		onclick={onopenpalette}
		title="Command palette (Ctrl K)"
	>
		<kbd class="kbd mr-1">⌘K</kbd>
		<span class="hidden sm:inline">command</span>
	</button>
	<button
		type="button"
		class="inline-flex shrink-0 items-center gap-1 rounded px-1 py-0.5 hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
		onclick={onopenhelp}
		title="Keyboard shortcuts (?)"
	>
		<CircleHelp class="size-3" aria-hidden="true" />
		<span class="hidden sm:inline">shortcuts</span>
	</button>
	<span class="hidden shrink-0 text-[var(--color-subtle)] lg:inline">WI-3</span>
</footer>
